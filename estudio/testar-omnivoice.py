"""Teste do OmniVoice (motor de voz do VoiceStudio): gera a mesma fala com cada personagem
e mede quanto tempo leva, pra comparar com o Chatterbox antes de trocar o motor do estúdio.
Saída: out/vozes-omnivoice/<personagem>.wav
"""
import asyncio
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

FRASES = {
    "dev": "Quem subiu isso na sexta? Eu juro que vou desligar esse servidor.",
    "codex": "Feito! Subi tudo, inclusive o ponto env.",
    "claude": "Antes de começar: até onde vai essa ponte, e quanto peso ela aguenta?",
    "chefe": "Ô, chegou o e-mail da fatura. Trinta e oito mil.",
}


def main():
    import soundfile as sf
    import torch
    from omnivoice import OmniVoice

    cfg = json.loads((dp.RAIZ / "estudio.config.json").read_text(encoding="utf-8"))
    refs = asyncio.run(dp.referencias(cfg))
    saida = dp.RAIZ / "out" / "vozes-omnivoice"
    saida.mkdir(parents=True, exist_ok=True)
    gpu = torch.cuda.is_available()
    print(f"⏳ carregando o OmniVoice na {'GPU' if gpu else 'CPU'} (na primeira vez baixa o modelo)...")
    t0 = time.time()
    modelo = OmniVoice.from_pretrained("k2-fsa/OmniVoice", device_map="cuda:0" if gpu else "cpu",
                                       dtype=torch.float16 if gpu else torch.float32)
    print(f"   carregou em {time.time() - t0:.0f} s")
    passos = int(cfg.get("omnivoice_passos", 16))
    for quem, frase in FRASES.items():
        per = dp.PERSONAGEM.get(quem, dp.PERSONAGEM["dev"])
        ref = refs.get(quem, refs["dev"])
        extra = {"ref_text": voz.texto_para_falar(voz.tokenizar(per["ref_texto"]))} if Path(ref).name.startswith("ref-") and per.get("ref_texto") else {}
        t1 = time.time()
        onda = modelo.generate(text=frase, ref_audio=str(ref), num_step=passos, **extra)[0]
        sf.write(str(saida / f"{quem}.wav"), onda, 24000)
        print(f"   {quem:7s} {len(onda) / 24000:4.1f} s de fala em {time.time() - t1:5.1f} s")
    print(f"✅ pronto: {saida}")
    print("Se gostou, coloque \"motor_voz\": \"omnivoice\" no estudio.config.json (ou no painel, em Ajustes).")


if __name__ == "__main__":
    main()
