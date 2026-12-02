"""Gera uma amostra de cada voz grátis do edge-tts em out/vozes/, pra você ouvir e escolher.

Uso: dê dois cliques em testar-vozes.bat (ou: py estudio/vozes.py)
Depois coloque o nome da voz que gostou em "voz" no estudio.config.json.
"""
import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import voz  # noqa: E402

FRASE = "o GTA 6 pede 212 GB e eu tenho NOVE. limpei o Docker, apaguei o node_modules, e a IA mandou comprar outro SSD. vou vender ovo na feira, sério"


async def main():
    import edge_tts
    saida = voz.RAIZ / "out" / "vozes"
    saida.mkdir(parents=True, exist_ok=True)
    todas = await edge_tts.list_voices()
    escolhidas = [v["ShortName"] for v in todas if v["Locale"] == "pt-BR" or ("Multilingual" in v["ShortName"] and v["Gender"] == "Male" and v["Locale"].startswith("en-"))]
    texto = voz.texto_para_falar(voz.tokenizar(FRASE))
    print(f"Gerando {len(escolhidas)} amostras em out/vozes/ ...")
    for nome in escolhidas:
        for emocao in ("puto", "surtando"):
            arquivo = saida / f"{nome}__{emocao}.mp3"
            try:
                await voz.narrar_edge(texto, emocao, nome, "+8%", arquivo)
                print(f"   ✅ {arquivo.name}")
            except Exception as erro:
                print(f"   ⚠️  {nome}: {erro}")
    print("\nPronto. Ouça e coloque o nome (a parte antes de __) em \"voz\" no estudio.config.json.")


if __name__ == "__main__":
    asyncio.run(main())
