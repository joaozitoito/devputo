"""Teste das vozes novas: compara o Edge atual com o Chatterbox (open source, roda no processador).

Gera em out/vozes-novas/:
  1-edge.mp3                 a voz de hoje
  2-chatterbox-calmo.wav     Chatterbox, emoção normal, timbre clonado do Edge
  3-chatterbox-puto.wav      Chatterbox, emoção exagerada (o devputo puto)
  4-chatterbox-sua-voz.wav   só se existir out/vozes-novas/referencia.wav (uns 10 s da voz que você quer)
e mostra quanto tempo cada um levou, pra saber se aguenta 5 vídeos por dia no seu PC.

Rodar pelo testar-vozes-novas.bat (ele instala tudo num ambiente separado: não mexe no resto do estúdio).
"""
import asyncio
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import voz  # noqa: E402  (mesma pronúncia e mesma voz do estúdio)

FALAS = [
    "Mano, o docker subiu, o ponto env tá certo, e mesmo assim deu erro na produção.",
    "Fiz um commit sexta às seis da tarde. SEXTA. Seis da tarde. Que porra eu tava pensando?",
    "Pedi pra IA arrumar o login e ela APAGOU o login. Sem login, sem bug, né, caralho?",
]
PASTA = voz.RAIZ / "out" / "vozes-novas"


def texto(t):
    return voz.texto_para_falar(voz.tokenizar(t))


async def edge(destino):
    cfg = json.loads((voz.RAIZ / "estudio.config.json").read_text(encoding="utf-8"))
    partes = []
    for i, f in enumerate(FALAS):
        arq = PASTA / f"_edge-{i}.mp3"
        await voz.narrar_edge(texto(f), "puto", cfg.get("voz", "pt-BR-AntonioNeural"), cfg.get("velocidade", "+8%"), arq)
        partes.append(arq)
    with open(destino, "wb") as saida:  # mp3 emenda bem concatenando os bytes
        for arq in partes:
            saida.write(arq.read_bytes())
    return partes[0]


def chatterbox(modelo, destino, referencia, exagero, cfg_peso):
    import numpy as np
    import soundfile as sf
    pedacos = []
    for f in FALAS:
        wav = modelo.generate(texto(f), language_id="pt", audio_prompt_path=str(referencia), exaggeration=exagero, cfg_weight=cfg_peso)
        pedacos.append(wav.squeeze().cpu().numpy())
        pedacos.append(np.zeros(int(modelo.sr * 0.35), dtype=np.float32))
    sf.write(str(destino), np.concatenate(pedacos), modelo.sr)


def main():
    PASTA.mkdir(parents=True, exist_ok=True)
    tempos = {}
    t = time.time()
    ref_edge = asyncio.run(edge(PASTA / "1-edge.mp3"))
    tempos["edge"] = time.time() - t
    print(f"✅ edge: {tempos['edge']:.0f} s")

    print("⏳ carregando o Chatterbox (na primeira vez ele baixa uns GB de modelo; demora)...")
    from chatterbox.mtl_tts import ChatterboxMultilingualTTS
    t = time.time()
    modelo = ChatterboxMultilingualTTS.from_pretrained(device="cpu")
    print(f"   carregou em {time.time() - t:.0f} s")

    testes = [("2-chatterbox-calmo.wav", ref_edge, 0.5, 0.5), ("3-chatterbox-puto.wav", ref_edge, 0.9, 0.3)]
    sua = PASTA / "referencia.wav"
    if sua.exists():
        testes.append(("4-chatterbox-sua-voz.wav", sua, 0.8, 0.35))
    for nome, ref, exagero, peso in testes:
        t = time.time()
        chatterbox(modelo, PASTA / nome, ref, exagero, peso)
        tempos[nome] = time.time() - t
        print(f"✅ {nome}: {tempos[nome]:.0f} s pras 3 falas")

    media = sum(v for k, v in tempos.items() if k != "edge") / max(1, len(tempos) - 1)
    print()
    print(f"⏱️  Chatterbox: ~{media:.0f} s pra 3 falas. Um vídeo tem umas 9 a 11 falas: ~{media / 3 * 10 / 60:.1f} min de narração por vídeo.")
    (PASTA / "tempos.json").write_text(json.dumps(tempos, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
