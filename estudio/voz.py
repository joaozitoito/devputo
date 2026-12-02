"""Agente de voz: narra cada fala com emoção e marca o tempo de cada palavra.

Uso (o "npm run video" chama sozinho):
    python estudio/voz.py <roteiro.json> <pasta de saída> <voz edge> <velocidade> [motor]

Motores:
    gemini  TTS do Gemini com instrução de emoção (precisa de GEMINI_API_KEY no .env).
            Se falhar (sem chave, sem cota), cai sozinho pro edge.
    edge    edge-tts (grátis), variando velocidade, tom e volume conforme a emoção.

Cada fala pode ter "emocao": puto, surtando, cansado, aliviado, desconfiado ou normal.
Palavras entre chaves, como {porra}, são faladas inteiras, mas viram "p*rra" na legenda
e ganham bip no vídeo. prompts/pronuncia.json corrige a pronúncia (ex.: IA → i-a).
"""
import asyncio
import base64
import json
import os
import re
import shutil
import subprocess
import sys
import urllib.request
import wave
from array import array
from pathlib import Path

TICKS_POR_SEGUNDO = 10_000_000
RAIZ = Path(__file__).resolve().parent.parent

# ---------- emoções ----------
ESTILO_GEMINI = {
    "puto": "MUITO irritado, bufando, sarcástico, falando rápido e alto, com ódio na voz",
    "surtando": "GRITANDO de raiva, explodindo, descontrolado, muito rápido, quase sem fôlego",
    "cansado": "exausto e de saco cheio, voz arrastada, suspirando de raiva contida",
    "aliviado": "quase chorando de alívio, emocionado, voz tremendo",
    "desconfiado": "desconfiado e tenso, falando baixo, paranoico, irritado",
    "normal": "debochado e impaciente, rápido, como quem está de mau humor",
}
PROSODIA_EDGE = {  # (velocidade extra, tom, volume). O edge não grita, então a raiva vem de velocidade + tom alto.
    "puto": ("+6%", "+6Hz", "+30%"),
    "surtando": ("+14%", "+16Hz", "+50%"),
    "cansado": ("-12%", "-8Hz", "+0%"),
    "aliviado": ("-4%", "+8Hz", "+10%"),
    "desconfiado": ("-8%", "-4Hz", "+0%"),
    "normal": ("+2%", "+4Hz", "+20%"),
}


def emocao_da_fala(fala, tokens):
    e = (fala.get("emocao") or "").lower()
    if e in ESTILO_GEMINI:
        return e
    caps = sum(t["caps"] for t in tokens)
    return "surtando" if caps >= 3 else "puto" if caps or fala.get("tremida") else "normal"


# ---------- texto ----------
def normalizar(palavra):
    return re.sub(r"[^\w]", "", palavra.lower())


def censurar(palavra):
    letras = [i for i, ch in enumerate(palavra) if ch.isalpha()]
    if len(letras) < 2:
        return palavra
    i = letras[1]
    return palavra[:i] + "*" + palavra[i + 1:]


def carregar_pronuncia():
    arq = RAIZ / "prompts" / "pronuncia.json"
    if not arq.exists():
        return {}
    dados = json.loads(arq.read_text(encoding="utf-8"))
    # Siglas em maiúsculo (IA, PC) valem do jeito que estão; o resto vale em qualquer caixa.
    return {(k if k.isupper() else k.lower()): v for k, v in dados.items() if not k.startswith("_")}


PRONUNCIA = carregar_pronuncia()


def pronunciar(palavra):
    """Troca a palavra pela pronúncia do dicionário, mantendo a pontuação em volta."""
    # reticências no começo ("...tu fez") ficam de fora: senão viram "ponto tu fez"
    m = re.match(r"^((?:[\"'(…]|\.{2,})*)(.*?)([.,!?:;…\"')]*)$", palavra)
    antes, miolo, depois = m.groups()
    troca = PRONUNCIA.get(miolo) or PRONUNCIA.get(miolo.lower())
    if not troca and re.fullmatch(r"k{3,}", miolo.lower()):
        troca = "cá cá cá"  # kkk
    if not troca and miolo.startswith(".") and len(miolo) > 1:
        # extensão ou arquivo de ponto (.json, .env, .lua): "ponto" + a palavra
        resto = miolo[1:]
        troca = "ponto " + (PRONUNCIA.get(resto) or PRONUNCIA.get(resto.lower()) or resto)
    if not troca and re.fullmatch(r"[A-Za-z_][\w-]*(\.[A-Za-z][\w-]*)+", miolo):
        # arquivo com extensão (config.json, script.lua): cada pedaço, separado por "ponto"
        troca = " ponto ".join(PRONUNCIA.get(p) or PRONUNCIA.get(p.lower()) or p for p in miolo.split("."))
    return antes + (troca or miolo) + depois


def tokenizar(texto):
    tokens = []
    for bruto in texto.split():
        bip = "{" in bruto or "}" in bruto
        limpo = bruto.replace("{", "").replace("}", "")
        if not limpo:
            continue
        tokens.append({
            "falado": pronunciar(limpo),
            "legenda": censurar(limpo) if bip else limpo,
            "bip": bip,
            "caps": sum(c.isalpha() for c in limpo) >= 2 and limpo.upper() == limpo,
        })
    return tokens


def texto_para_falar(tokens):
    # Em minúsculas pro TTS não soletrar as palavras em CAPS.
    # O hífen das pronúncias ("guit-ignór") é só pra leitura humana; pra voz vira espaço.
    texto = " ".join(t["falado"] for t in tokens).lower()
    return re.sub(r"(?<=\w)-(?=\w)", " ", texto)


# ---------- tempos ----------
def alinhar(tokens, marcas, duracao):
    """Liga cada palavra a uma marca de tempo do edge-tts. O que não casar é interpolado."""
    tempos = [None] * len(tokens)
    j = 0
    for i, tok in enumerate(tokens):
        alvo = normalizar(tok["falado"].split("-")[0].split(" ")[0])
        if not alvo:
            continue
        for k in range(j, min(j + 5, len(marcas))):
            marca = normalizar(marcas[k][2])
            if marca and (marca == alvo or marca.startswith(alvo) or alvo.startswith(marca)):
                tempos[i] = [marcas[k][0], marcas[k][0] + marcas[k][1]]
                j = k + 1
                break
    i = 0
    while i < len(tempos):
        if tempos[i] is not None:
            i += 1
            continue
        ini_b = i
        while i < len(tempos) and tempos[i] is None:
            i += 1
        ini = tempos[ini_b - 1][1] if ini_b > 0 else 0.0
        fim = tempos[i][0] if i < len(tempos) else duracao
        passo = max(fim - ini, 0.05) / (i - ini_b)
        for n, idx in enumerate(range(ini_b, i)):
            tempos[idx] = [ini + n * passo, ini + (n + 1) * passo]
    for tok, (ini, fim) in zip(tokens, tempos):
        tok["ini"] = round(ini, 3)
        tok["fim"] = round(max(fim, ini + 0.08), 3)
    return tokens


def tempos_estimados(tokens, duracao):
    """O Gemini não devolve o tempo de cada palavra: estima pelo tamanho da palavra e pelas pausas."""
    inicio, fim_util = 0.12, max(duracao - 0.15, 0.3)
    pesos, pausas = [], []
    for t in tokens:
        pesos.append(len(re.sub(r"[^\w]", "", t["falado"])) + 1.5)
        p = t["legenda"]
        pausas.append(0.28 if re.search(r"[.!?…]$", p) else 0.14 if re.search(r"[,:;]$", p) else 0.0)
    total_pausa = sum(pausas[:-1])
    fala_util = max(fim_util - inicio - total_pausa, 0.2)
    por_peso = fala_util / max(sum(pesos), 1)
    cursor = inicio
    for t, w, p in zip(tokens, pesos, pausas):
        t["ini"] = round(cursor, 3)
        cursor += w * por_peso
        t["fim"] = round(cursor, 3)
        cursor += p
    return tokens


def duracao_audio(arquivo, reserva):
    if arquivo.suffix == ".wav":
        with wave.open(str(arquivo)) as w:
            return w.getnframes() / w.getframerate()
    if shutil.which("ffprobe"):
        r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(arquivo)], capture_output=True, text=True)
        try:
            return float(r.stdout.strip())
        except ValueError:
            pass
    return reserva


# ---------- cortar o áudio do Gemini nas pausas ----------
def ler_wav(arquivo):
    with wave.open(str(arquivo)) as w:
        taxa = w.getframerate()
        amostras = array("h", w.readframes(w.getnframes()))
    return taxa, amostras


def salvar_wav(arquivo, taxa, amostras):
    with wave.open(str(arquivo), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(taxa)
        w.writeframes(amostras.tobytes())


def cortar_nas_pausas(taxa, amostras, n_partes):
    """Acha os n_partes-1 silêncios mais longos e corta no meio de cada um. Devolve [(ini, fim)] em amostras."""
    janela = int(taxa * 0.02)
    energia = []
    for i in range(0, len(amostras), janela):
        bloco = amostras[i:i + janela]
        energia.append(max((abs(x) for x in bloco), default=0))
    limiar = max(energia) * 0.04 if energia else 0
    silencios, ini = [], None
    for k, e in enumerate(energia + [limiar + 1]):
        if e <= limiar and ini is None:
            ini = k
        elif e > limiar and ini is not None:
            if ini > 0 and k < len(energia) and (k - ini) * 0.02 >= 0.25:
                silencios.append((k - ini, ini, k))
            ini = None
    if len(silencios) < n_partes - 1:
        raise RuntimeError(f"o Gemini juntou as falas (achei {len(silencios)} pausas, precisava de {n_partes - 1})")
    escolhidos = sorted(sorted(silencios, reverse=True)[:n_partes - 1], key=lambda s: s[1])
    cortes = [((a + b) // 2) * janela for _, a, b in escolhidos]
    bordas = [0] + cortes + [len(amostras)]
    partes = []
    for a, b in zip(bordas, bordas[1:]):
        # tira o silêncio das pontas, deixando 0,1 s de respiro
        bloco_ini = a // janela
        bloco_fim = max(b // janela - 1, bloco_ini)
        while bloco_ini < bloco_fim and energia[bloco_ini] <= limiar:
            bloco_ini += 1
        while bloco_fim > bloco_ini and energia[bloco_fim] <= limiar:
            bloco_fim -= 1
        partes.append((max(a, bloco_ini * janela - int(taxa * 0.1)), min(b, (bloco_fim + 1) * janela + int(taxa * 0.12))))
    return partes


def conferir_cortes(partes, taxa, falas):
    """Cada pedaço tem que ter um tamanho compatível com o número de palavras da fala.
    Se o Gemini pausou no meio de uma frase, os cortes saem trocados e a legenda desencaixa."""
    for (a, b), (_, tokens, _) in zip(partes, falas):
        seg_por_palavra = (b - a) / taxa / max(len(tokens), 1)
        if not 0.17 <= seg_por_palavra <= 0.8:
            raise RuntimeError(f"os cortes do áudio não bateram com as falas ({seg_por_palavra:.2f} s por palavra)")


def aumentar_volume(amostras):
    pico = max((abs(x) for x in amostras), default=0)
    if not pico:
        return amostras
    ganho = min(29000 / pico, 4.0)
    return array("h", (int(x * ganho) for x in amostras))


# ---------- motores ----------
def ler_env():
    arq = RAIZ / ".env"
    if arq.exists():
        for linha in arq.read_text(encoding="utf-8").splitlines():
            m = re.match(r"^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$", linha)
            if m and not os.environ.get(m.group(1)):
                os.environ[m.group(1)] = m.group(2).strip("\"'")


def narrar_gemini_video(linhas, destino, cfg):
    """Uma chamada só pro vídeo inteiro (economiza a cota grátis e a voz fica igual do começo ao fim).
    linhas = [(texto, emocao)]. Pede uma pausa longa entre as falas pra depois cortar nos silêncios."""
    roteiro = "\n".join(f"[{ESTILO_GEMINI[e]}] {t}" for t, e in linhas)
    prompt = (
        "Você é a voz do devputo, um programador brasileiro jovem, de saco cheio e com raiva de tudo. "
        "Fale em português do Brasil. Leia as falas abaixo, uma por linha, na ordem. "
        "O que está entre colchetes é só o jeito de falar aquela linha: NÃO leia os colchetes. "
        "Leia exatamente o texto, sem acrescentar nem tirar nada, e faça uma pausa de um segundo inteiro entre uma linha e outra.\n\n"
        + roteiro)
    _chamar_gemini(prompt, destino, cfg)


def _chamar_gemini(prompt, destino, cfg):
    chave = os.environ.get("GEMINI_API_KEY")
    if not chave:
        raise RuntimeError("sem GEMINI_API_KEY")
    modelo = cfg.get("modelo_tts", "gemini-2.5-flash-preview-tts")
    corpo = json.dumps({
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {
            "responseModalities": ["AUDIO"],
            "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": cfg.get("voz_gemini", "Fenrir")}}},
        },
    }).encode()
    req = urllib.request.Request(
        f"https://generativelanguage.googleapis.com/v1beta/models/{modelo}:generateContent",
        data=corpo, headers={"content-type": "application/json", "x-goog-api-key": chave})
    with urllib.request.urlopen(req, timeout=180) as resp:
        dados = json.loads(resp.read())
    parte = next(p for p in dados["candidates"][0]["content"]["parts"] if "inlineData" in p)
    mime = parte["inlineData"].get("mimeType", "")
    taxa = int(re.search(r"rate=(\d+)", mime).group(1)) if "rate=" in mime else 24000
    with wave.open(str(destino), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(taxa)
        w.writeframes(base64.b64decode(parte["inlineData"]["data"]))


# Esquete 3D: cada personagem tem voz própria (voz, velocidade, tom, volume).
PERSONAGENS = {
    "codex": ("pt-BR-ThalitaMultilingualNeural", "+16%", "+14Hz", "+20%"),  # robozinho ansioso
    "claude": ("pt-BR-FranciscaNeural", "+2%", "-4Hz", "+10%"),             # polvinho calmo
    # elenco humano das esquetes (o Chatterbox usa isso como referência de timbre)
    "chefe": ("pt-BR-AntonioNeural", "-6%", "-14Hz", "+10%"),
    "colega": ("pt-BR-AntonioNeural", "+12%", "+10Hz", "+10%"),
    "cliente": ("pt-BR-FranciscaNeural", "+4%", "-10Hz", "+10%"),
    "professor": ("pt-BR-AntonioNeural", "-10%", "-20Hz", "+10%"),
    "estagiario": ("pt-BR-AntonioNeural", "+14%", "+18Hz", "+10%"),
    "mae": ("pt-BR-FranciscaNeural", "+6%", "+4Hz", "+10%"),
}


async def narrar_edge(texto, emocao, voz, velocidade_base, destino, personagem=None):
    import edge_tts
    if personagem in PERSONAGENS:
        voz, rate, tom, volume = PERSONAGENS[personagem]
    else:
        extra, tom, volume = PROSODIA_EDGE[emocao]
        rate = f"{int(velocidade_base.rstrip('%')) + int(extra.rstrip('%')):+d}%"
    try:
        com = edge_tts.Communicate(texto, voz, rate=rate, pitch=tom, volume=volume, boundary="WordBoundary")
    except TypeError:
        com = edge_tts.Communicate(texto, voz, rate=rate, pitch=tom, volume=volume)
    marcas = []
    with open(destino, "wb") as f:
        async for pedaco in com.stream():
            if pedaco["type"] == "audio":
                f.write(pedaco["data"])
            elif pedaco["type"] == "WordBoundary":
                marcas.append((pedaco["offset"] / TICKS_POR_SEGUNDO, pedaco["duration"] / TICKS_POR_SEGUNDO, pedaco["text"]))
    return marcas


async def main():
    ler_env()
    roteiro = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    saida = Path(sys.argv[2])
    saida.mkdir(parents=True, exist_ok=True)
    voz = sys.argv[3] if len(sys.argv) > 3 else "pt-BR-AntonioNeural"
    velocidade = sys.argv[4] if len(sys.argv) > 4 else "+20%"
    motor = sys.argv[5] if len(sys.argv) > 5 else "edge"
    cfg = json.loads((RAIZ / "estudio.config.json").read_text(encoding="utf-8"))

    falas = []
    for fala in roteiro["falas"]:
        tokens = tokenizar(fala["texto"])
        falas.append((fala, tokens, emocao_da_fala(fala, tokens)))

    resultado = None
    if any(f.get("quem") not in (None, "dev") for f, _, _ in falas):
        motor = "edge"  # esquete com vários personagens: cada um com a sua voz do edge
    if motor == "gemini":
        try:
            completo = saida / "narracao-gemini.wav"
            narrar_gemini_video([(texto_para_falar(t), e) for _, t, e in falas], completo, cfg)
            taxa, amostras = ler_wav(completo)
            partes = cortar_nas_pausas(taxa, amostras, len(falas))
            conferir_cortes(partes, taxa, falas)
            resultado = []
            for n, ((fala, tokens, emocao), (a, b)) in enumerate(zip(falas, partes), start=1):
                arquivo = saida / f"fala-{n:02d}.wav"
                salvar_wav(arquivo, taxa, aumentar_volume(amostras[a:b]))
                duracao = (b - a) / taxa
                resultado.append({"audio": arquivo.name, "duracao": round(duracao, 3), "palavras": tempos_estimados(tokens, duracao), "emocao": emocao})
                print(f"   🎙️  fala {n:02d} [{emocao}] ({duracao:.1f} s): {fala['texto']}")
            print("   ✅ voz do Gemini (uma chamada pro vídeo inteiro)")
        except Exception as erro:  # sem chave, sem cota, rede, pausas erradas: o vídeo inteiro vai no edge
            print(f"   ⚠️  TTS do Gemini falhou ({str(erro)[:140]}). O vídeo inteiro vai com o edge-tts, pra voz não mudar no meio.")
            resultado = None

    if resultado is None:
        resultado = []
        for n, (fala, tokens, emocao) in enumerate(falas, start=1):
            arquivo = saida / f"fala-{n:02d}.mp3"
            marcas = await narrar_edge(texto_para_falar(tokens), emocao, voz, velocidade, arquivo, fala.get("quem"))
            fim_marcas = (marcas[-1][0] + marcas[-1][1] + 0.15) if marcas else 1.5
            duracao = duracao_audio(arquivo, fim_marcas)
            palavras = alinhar(tokens, marcas, duracao)
            resultado.append({"audio": arquivo.name, "duracao": round(duracao, 3), "palavras": palavras, "emocao": emocao})
            print(f"   🎙️  fala {n:02d} [{emocao}] ({duracao:.1f} s): {fala['texto']}")

    (saida / "tempos.json").write_text(json.dumps(resultado, ensure_ascii=False, indent=2), encoding="utf-8")


if __name__ == "__main__":
    asyncio.run(main())
