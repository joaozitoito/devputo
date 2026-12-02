"""Dublagem do vídeo da ponte (Teste3D): uma voz pra cada personagem, com o Chatterbox.

Lê as falas direto do remotion/tres/Teste3D.jsx (lista PLANOS), gera um áudio por fala em
public/render/ponte/ e escreve o dub.json que o Remotion usa pra cronometrar o vídeo.

  python estudio/dublar-ponte.py           (Chatterbox, ~40 s por fala no processador)
  python estudio/dublar-ponte.py --edge    (voz rápida do Edge, pra testar o tempo)

Se parar no meio, rodar de novo continua de onde parou (falas iguais não são refeitas).
"""
import asyncio
import hashlib
import json
import re
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import voz  # noqa: E402  (pronúncia e vozes do estúdio)

RAIZ = voz.RAIZ
PASTA = RAIZ / "public" / "render" / "ponte"
CACHE = PASTA / "cache.json"
BRUTO = PASTA / "bruto"  # áudio cru do Chatterbox (o caro); o resto é refeito toda vez em segundos
USAR_EDGE = "--edge" in sys.argv

# Velocidade final de cada um (o Chatterbox fala arrastado; isso acelera sem mudar o tom).
# v3: bem menos aceleração (acima de ~1,2x as sílabas emendam e parece que a fala foi "comida").
# O ritmo agora vem de fala curta no roteiro, não de acelerar a voz.
VELOCIDADE = {"dev": 1.12, "codex": 1.18, "claude": 1.08, "chefe": 1.05, "colega": 1.1, "cliente": 1.08, "professor": 1.0, "estagiario": 1.15, "mae": 1.08}
PAUSA_MAX = 0.2  # pausa máxima dentro de uma fala, em segundos (vírgula precisa respirar)


def limpar(texto):
    """Tira o que o TTS lê errado: reticências viram vírgula (senão ele lê "ponto"), número vira palavra."""
    t = texto.replace("0,8", "zero vírgula oito")
    # nomes em inglês do jeito que se fala: CÓdex (não codÉx) e CLÁude
    t = re.sub(r"\bcodex\b", "códecs", t, flags=re.I)
    t = re.sub(r"\bclaude\b", "cláude", t, flags=re.I)
    t = re.sub(r"\s*\.{2,}\s*", ", ", t)
    return t.strip(" ,")


def falado(texto):
    return voz.texto_para_falar(voz.tokenizar(limpar(texto)))


def _biquad(x, sr, tipo, f0, ganho_db=0.0, q=0.707):
    """Filtro de EQ (receitas do RBJ): passa-alta ou sino."""
    import numpy as np
    from scipy.signal import lfilter
    w = 2 * np.pi * f0 / sr
    al = np.sin(w) / (2 * q)
    c = np.cos(w)
    if tipo == "alta":
        b = [(1 + c) / 2, -(1 + c), (1 + c) / 2]
        a = [1 + al, -2 * c, 1 - al]
    else:  # sino
        A = 10 ** (ganho_db / 40)
        b = [1 + al * A, -2 * c, 1 - al * A]
        a = [1 + al / A, -2 * c, 1 - al / A]
    return lfilter(np.array(b) / a[0], np.array(a) / a[0], x)


def _compressor(x, sr, limiar_db=-24.0, razao=3.0):
    """Compressor simples: segura os picos pra todas as falas soarem no mesmo volume."""
    import numpy as np
    from scipy.signal import lfilter
    k = np.exp(-1 / (sr * 0.03))
    env = lfilter([1 - k], [1, -k], np.abs(x))
    env = np.maximum(env, 1e-6)
    lim = 10 ** (limiar_db / 20)
    ganho = np.where(env > lim, (lim / env) ** (1 - 1 / razao), 1.0)
    ganho = lfilter([1 - k], [1, -k], ganho)  # suaviza pra não "bombear"
    return x * ganho


def tratar(onda, sr):
    """Tratamento de voz: tira as pausas compridas (com fade, sem corte seco), EQ, compressor e volume padrão.
    A velocidade NÃO é mexida aqui: o Remotion acelera na hora do render (atempo do ffmpeg, soa natural)."""
    import librosa
    import numpy as np
    onda = onda.astype("float64")
    # folga generosa + limiar baixo: consoante fraca no começo/fim da palavra (s, f, x) não é silêncio
    folga = int(sr * 0.08)
    fade = int(sr * 0.02)
    trechos = [(max(0, a - folga), min(len(onda), b + folga)) for a, b in librosa.effects.split(onda, top_db=48)]
    juntos = []
    for a, b in trechos:  # junta trechos que se encostaram depois da folga
        if juntos and a <= juntos[-1][1]:
            juntos[-1] = (juntos[-1][0], b)
        else:
            juntos.append((a, b))
    if juntos:
        rampa = np.linspace(0, 1, fade)
        partes = []
        for k, (a, b) in enumerate(juntos):
            if k:
                partes.append(np.zeros(min(a - juntos[k - 1][1], int(sr * PAUSA_MAX))))
            t = onda[a:b].copy()
            if len(t) > 2 * fade:
                t[:fade] *= rampa
                t[-fade:] *= rampa[::-1]
            partes.append(t)
        onda = np.concatenate(partes)
    onda = _biquad(onda, sr, "alta", 90)                 # tira ronco grave
    onda = _biquad(onda, sr, "sino", 280, -2.5, 1.0)     # tira o "abafado"
    onda = _biquad(onda, sr, "sino", 3200, 3.0, 0.9)     # presença: fala mais clara no celular
    onda = _biquad(onda, sr, "sino", 7500, -2.0, 1.2)    # menos chiado/sibilância
    rms = np.sqrt(np.mean(onda ** 2)) or 1e-6
    onda = onda * (10 ** (-16 / 20) / rms)
    onda = _compressor(onda, sr, -20, 3.0)
    rms = np.sqrt(np.mean(onda ** 2)) or 1e-6
    onda = onda * (10 ** (-17 / 20) / rms)                # todas as falas no mesmo volume
    onda = 0.8 * np.tanh(onda / 0.8)                     # limitador suave: nunca passa de 0.8
    onda = np.concatenate([np.zeros(int(sr * 0.03)), onda, np.zeros(int(sr * 0.06))])
    return onda.astype("float32")


# Cada personagem: voz do Edge que serve de referência de timbre, e o quanto de emoção o Chatterbox põe.
PERSONAGEM = {
    "dev": {"ref_texto": "Mano, o docker subiu, o env tá certo, e mesmo assim deu erro na produção. Que porra.", "exagero": 0.85, "cfg": 0.3},
    "codex": {"ref_texto": "Feito! Prontinho! Quer que eu faça mais alguma coisa? Eu faço tudo na hora!", "exagero": 0.7, "cfg": 0.4},
    "claude": {"ref_texto": "Antes de começar, deixa eu te perguntar umas coisas pra fazer do jeito certo.", "exagero": 0.35, "cfg": 0.5},
    "chefe": {"ref_texto": "Então, pessoal, rapidinho: o cliente pediu uma mudancinha pra hoje, nada demais.", "exagero": 0.5, "cfg": 0.5},
    "colega": {"ref_texto": "Mano, tu viu o que aconteceu no servidor? Eu não mexi em nada, juro.", "exagero": 0.6, "cfg": 0.4},
    "cliente": {"ref_texto": "Oi, tudo bem? É só um sitezinho simples, tipo o Facebook, mas mais barato.", "exagero": 0.5, "cfg": 0.5},
    "professor": {"ref_texto": "Bom dia, turma. O trabalho final é pra semana que vem, e vale metade da nota.", "exagero": 0.4, "cfg": 0.5},
    "estagiario": {"ref_texto": "Oi! Eu sou o estagiário novo! Posso rodar esse comando aqui na produção?", "exagero": 0.65, "cfg": 0.4},
    "mae": {"ref_texto": "Filho, já que tu é de informática, arruma a impressora da tia, ela não liga.", "exagero": 0.5, "cfg": 0.5},
}


def ler_planos():
    fonte = (RAIZ / "remotion" / "tres" / "Teste3D.jsx").read_text(encoding="utf-8")
    bloco = fonte.split("export const PLANOS = [", 1)[1].split("\n];", 1)[0]
    planos = []
    for linha in bloco.splitlines():
        m = re.match(r"\s*\[([\d.]+), '([^']*)', '([^']*)', '([^']*)', '([^']*)'(?:, (true|false))?", linha)
        if m:
            planos.append({"ini": float(m[1]), "camera": m[2], "pose": m[3], "quem": m[4], "texto": m[5], "destaque": m[6] == "true"})
    return planos


def duracao(arq):
    import soundfile as sf
    info = sf.info(str(arq))
    return info.frames / info.samplerate


async def referencias(cfg):
    refs = {}
    for quem, p in PERSONAGEM.items():
        arq = PASTA / f"ref-{quem}.mp3"
        sua = RAIZ / "out" / "vozes-novas" / "referencia.wav"
        if quem == "dev" and sua.exists():
            refs[quem] = sua
            continue
        if not arq.exists():
            emocao = "puto" if quem == "dev" else "normal"
            await voz.narrar_edge(voz.texto_para_falar(voz.tokenizar(p["ref_texto"])), emocao, cfg.get("voz", "pt-BR-AntonioNeural"),
                                  cfg.get("velocidade", "+8%"), arq, None if quem == "dev" else quem)
        refs[quem] = arq
    return refs


def main():
    PASTA.mkdir(parents=True, exist_ok=True)
    cfg = json.loads((RAIZ / "estudio.config.json").read_text(encoding="utf-8"))
    planos = ler_planos()
    falas = [(i, p) for i, p in enumerate(planos) if p["texto"]]
    cache = json.loads(CACHE.read_text(encoding="utf-8")) if CACHE.exists() else {}
    motor = "edge" if USAR_EDGE else "chatterbox"
    print(f"🎙️  {len(falas)} falas pra dublar ({motor})")
    refs = asyncio.run(referencias(cfg))

    BRUTO.mkdir(exist_ok=True)
    import librosa
    import soundfile as sf
    # aproveita o que já foi gerado na versão antiga do cache (índice -> chave), se o texto falado não mudou
    for k, v in list(cache.items()):
        if "|" in k or not isinstance(v, dict) or "chave" not in v:
            continue
        m, q, texto, dest = v["chave"].split("|")
        arq_velho = PASTA / f"{int(k):02d}-{q}.wav"
        if voz.texto_para_falar(voz.tokenizar(texto)) == falado(texto) and arq_velho.exists():
            nova = f"{m}|{q}|{falado(texto)}|{dest}"
            bruto = BRUTO / (hashlib.md5(nova.encode()).hexdigest()[:12] + ".wav")
            if not bruto.exists():
                bruto.write_bytes(arq_velho.read_bytes())
            cache[nova] = {"bruto": bruto.name}
        del cache[k]

    modelo = None
    resultado = []
    inicio = time.time()
    feitas = 0
    a_fazer = sum(1 for _, p in falas if f"{motor}|{p['quem']}|{falado(p['texto'])}|{p['destaque']}" not in cache)
    print(f"   {len(falas) - a_fazer} já prontas, {a_fazer} pra gerar")
    for i, p in falas:
        texto = falado(p["texto"])
        chave = f"{motor}|{p['quem']}|{texto}|{p['destaque']}"
        bruto = BRUTO / (hashlib.md5(chave.encode()).hexdigest()[:12] + ".wav")
        if chave not in cache or not bruto.exists():
            if USAR_EDGE:
                mp3 = bruto.with_suffix(".mp3")
                emocao = "surtando" if p["destaque"] else "puto"
                asyncio.run(voz.narrar_edge(texto, emocao, cfg.get("voz", "pt-BR-AntonioNeural"), cfg.get("velocidade", "+8%"), mp3, None if p["quem"] == "dev" else p["quem"]))
                onda, sr = librosa.load(str(mp3), sr=None)
                sf.write(str(bruto), onda, sr)
                mp3.unlink(missing_ok=True)
            else:
                if modelo is None:
                    print("⏳ carregando o Chatterbox...")
                    from chatterbox.mtl_tts import ChatterboxMultilingualTTS
                    modelo = ChatterboxMultilingualTTS.from_pretrained(device="cpu")
                per = PERSONAGEM[p["quem"]]
                exagero = 1.0 if (p["quem"] == "dev" and p["destaque"]) else per["exagero"]
                onda = modelo.generate(texto, language_id="pt", audio_prompt_path=str(refs[p["quem"]]), exaggeration=exagero, cfg_weight=per["cfg"])
                onda, _ = librosa.effects.trim(onda.squeeze().cpu().numpy(), top_db=35)
                sf.write(str(bruto), onda, modelo.sr)
            cache[chave] = {"bruto": bruto.name}
            CACHE.write_text(json.dumps(cache, ensure_ascii=False, indent=1), encoding="utf-8")
            feitas += 1
            gasto = time.time() - inicio
            print(f"   {feitas:2d}/{a_fazer} {p['quem']:6s} \"{texto}\"   (~{gasto / feitas * (a_fazer - feitas) / 60:.0f} min pra acabar)")
        onda, sr = librosa.load(str(bruto), sr=None)
        final = tratar(onda, sr)
        vel = 1 if USAR_EDGE else VELOCIDADE[p["quem"]]
        arq = PASTA / f"{i:02d}-{p['quem']}.wav"
        sf.write(str(arq), final, sr)
        resultado.append({"plano": i, "audio": f"render/ponte/{arq.name}", "duracao": round(len(final) / sr / vel, 3), "velocidade": vel})

    trilha = "musica/devputo_phonk2.mp3" if (RAIZ / "public" / "musica" / "devputo_phonk2.mp3").exists() else None
    (PASTA / "dub.json").write_text(json.dumps({"motor": motor, "trilha": trilha, "falas": resultado}, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"✅ dublagem pronta: public/render/ponte/dub.json ({sum(f['duracao'] for f in resultado):.0f} s de fala)")


if __name__ == "__main__":
    main()
