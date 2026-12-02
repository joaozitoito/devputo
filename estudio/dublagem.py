"""Dublagem das esquetes 3D com as vozes novas (Chatterbox), uma voz por personagem.

Usa as mesmas vozes, o mesmo tratamento de áudio e o mesmo cache do vídeo da ponte (dublar-ponte.py).
Escreve o tempos.json no mesmo formato do voz.py, então o resto da esteira não muda.

  .venv-voz\\Scripts\\python estudio/dublagem.py roteiros/<id>.json public/render/<id>

Fala que já foi gerada antes (mesmo personagem, mesmo texto) sai do cache na hora.
"""
import asyncio
import hashlib
import importlib.util
import json
import sys
import time
from pathlib import Path

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI))
import voz  # noqa: E402

_spec = importlib.util.spec_from_file_location("dublar_ponte", AQUI / "dublar-ponte.py")
dp = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(dp)


def exagero_da_fala(fala):
    """Quanto de emoção: dev surtando/gritando vai no talo."""
    per = dp.PERSONAGEM.get(fala.get("quem", "dev"), dp.PERSONAGEM["dev"])
    texto = fala.get("texto", "")
    letras = [c for c in texto if c.isalpha()]
    gritando = letras and sum(c.isupper() for c in letras) / len(letras) > 0.5
    # 0.8 no máximo: acima disso o Chatterbox atropela e engole palavra
    if fala.get("quem", "dev") == "dev" and (fala.get("pose") == "surtar" or gritando or "porra" in texto.lower() or "caralho" in texto.lower()):
        return 0.8
    return min(per["exagero"], 0.75)


def main():
    import librosa
    import soundfile as sf

    roteiro = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    saida = Path(sys.argv[2])
    saida.mkdir(parents=True, exist_ok=True)
    dp.PASTA.mkdir(parents=True, exist_ok=True)
    dp.BRUTO.mkdir(exist_ok=True)
    cfg = json.loads((dp.RAIZ / "estudio.config.json").read_text(encoding="utf-8"))
    refs = asyncio.run(dp.referencias(cfg))

    falas = roteiro["falas"]
    # motor: "omnivoice" (mais rápido, clona a voz de referência) ou "chatterbox" (padrão antigo).
    # escolha no estudio.config.json → "motor_voz". Se o OmniVoice não estiver instalado, volta pro Chatterbox.
    motor = cfg.get("motor_voz", "chatterbox")
    if motor == "omnivoice" and importlib.util.find_spec("omnivoice") is None:
        print("⚠️  motor_voz = omnivoice, mas ele não está instalado (rode instalar-omnivoice.bat). Usando o Chatterbox.")
        motor = "chatterbox"
    chaves = []
    for f in falas:
        quem = f.get("quem", "dev")
        texto = dp.falado(f["texto"])
        prefixo = "omnivoice-v1" if motor == "omnivoice" else "chatterbox-v3"
        chaves.append((quem, texto, f"{prefixo}|{quem}|{texto}|{exagero_da_fala(f)}"))
    faltam = [k for k in chaves if not (dp.BRUTO / (hashlib.md5(k[2].encode()).hexdigest()[:12] + ".wav")).exists()]
    print(f"🎙️  {len(falas)} falas ({len(falas) - len(faltam)} já prontas, {len(faltam)} pra gerar com o {motor})")

    modelo = None
    inicio = time.time()
    feitas = 0
    resultado = []
    for n, (f, (quem, texto, chave)) in enumerate(zip(falas, chaves), start=1):
        bruto = dp.BRUTO / (hashlib.md5(chave.encode()).hexdigest()[:12] + ".wav")
        if not bruto.exists():
            per = dp.PERSONAGEM.get(quem, dp.PERSONAGEM["dev"])
            ref = refs.get(quem, refs["dev"])
            if motor == "omnivoice":
                if modelo is None:
                    print("⏳ carregando o OmniVoice...")
                    import torch
                    from omnivoice import OmniVoice
                    gpu = torch.cuda.is_available()
                    modelo = OmniVoice.from_pretrained("k2-fsa/OmniVoice", device_map="cuda:0" if gpu else "cpu",
                                                       dtype=torch.float16 if gpu else torch.float32)
                    print(f"   rodando na {'GPU' if gpu else 'CPU'}")
                extra = {}
                # a referência gerada pelo estúdio tem texto conhecido (evita carregar o Whisper)
                if Path(ref).name.startswith("ref-") and per.get("ref_texto"):
                    extra["ref_text"] = voz.texto_para_falar(voz.tokenizar(per["ref_texto"]))
                onda = modelo.generate(text=texto, ref_audio=str(ref), num_step=int(cfg.get("omnivoice_passos", 16)), **extra)[0]
                onda, _ = librosa.effects.trim(onda, top_db=55)
                sf.write(str(bruto), onda, 24000)
            else:
                if modelo is None:
                    print("⏳ carregando o Chatterbox...")
                    from chatterbox.mtl_tts import ChatterboxMultilingualTTS
                    modelo = ChatterboxMultilingualTTS.from_pretrained(device="cpu")
                onda = modelo.generate(texto, language_id="pt", audio_prompt_path=str(ref),
                                       exaggeration=exagero_da_fala(f), cfg_weight=per["cfg"])
                onda, _ = librosa.effects.trim(onda.squeeze().cpu().numpy(), top_db=55)  # só o silêncio de verdade
                sf.write(str(bruto), onda, modelo.sr)
            feitas += 1
            gasto = time.time() - inicio
            print(f"   {feitas:2d}/{len(faltam)} {quem:6s} \"{texto}\"   (~{gasto / feitas * (len(faltam) - feitas) / 60:.0f} min pra acabar)", flush=True)
        onda, sr = librosa.load(str(bruto), sr=None)
        final = dp.tratar(onda, sr)
        vel = dp.VELOCIDADE.get(quem, 1.1)
        arq = saida / f"fala-{n:02d}.wav"
        sf.write(str(arq), final, sr)
        duracao = round(len(final) / sr / vel, 3)
        tokens = voz.tokenizar(f["texto"])
        resultado.append({"audio": arq.name, "duracao": duracao, "velocidade": vel,
                          "palavras": voz.tempos_estimados(tokens, duracao), "emocao": motor})
    (saida / "tempos.json").write_text(json.dumps(resultado, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"✅ dublagem pronta ({sum(r['duracao'] for r in resultado):.0f} s de fala)")


if __name__ == "__main__":
    main()
