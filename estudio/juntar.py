# Junta as partes da narração (uma por voz) numa faixa só, com respiros entre as frases,
# e monta a linha do tempo inteira. Respiro padrão 0,3 s; "pausas" no partes.json alonga onde precisa
# (carimbo e número na tela precisam de ~1,5 s pra serem lidos: regra do Onda).
# uso: python3 juntar.py partes.json pasta_audios(1.mp3, 2.mp3...) saida_dir
import json, subprocess, sys, importlib.util
spec = importlib.util.spec_from_file_location('lt', '/home/claude/devputo/estudio/linha-do-tempo.py'); lt = importlib.util.module_from_spec(spec); spec.loader.exec_module(lt)
partes, pasta, saida = json.load(open(sys.argv[1], encoding='utf8')), sys.argv[2], sys.argv[3]
RESPIRO = 0.3
frases, lista, t, n = [], [], 0.0, 0

def corta(arq, a, b, nome):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', arq, '-ss', f'{a:.3f}', '-to', f'{b:.3f}', '-ar', '44100', '-ac', '1', f'{saida}/{nome}'], check=True)

def silencio(d, nome):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono', '-t', f'{d:.3f}', f'{saida}/{nome}'], check=True)

for i, p in enumerate(partes):
    arq = f'{pasta}/{i + 1}.mp3'
    l = lt.linha(arq, p['frases'])['frases']
    orig = [(f['ini'], f['fim']) for f in l]  # tempos dentro do arquivo da parte, antes de deslocar
    for j, f in enumerate(l):
        a = 0.0 if j == 0 else (orig[j - 1][1] + orig[j][0]) / 2  # corta no meio da pausa entre as frases
        b = orig[j][1] + 0.05 if j == len(l) - 1 else (orig[j][1] + orig[j + 1][0]) / 2
        desloc = t - a
        f['quem'] = p['quem']; f['ini'] = round(f['ini'] + desloc, 3); f['fim'] = round(f['fim'] + desloc, 3)
        for w in f['palavras']: w['ini'] = round(w['ini'] + desloc, 3); w['fim'] = round(w['fim'] + desloc, 3)
        frases.append(f)
        corta(arq, a, b, f'seg{n}.wav'); lista.append(f"file 'seg{n}.wav'")
        pausa = (p.get('pausas') or {}).get(str(j), RESPIRO)
        silencio(pausa, f'pau{n}.wav'); lista.append(f"file 'pau{n}.wav'")
        t += (b - a) + pausa; n += 1
open(f'{saida}/lista.txt', 'w').write('\n'.join(lista))
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', f'{saida}/lista.txt', f'{saida}/narracao.wav'], check=True)
total = round(frases[-1]['fim'] + 0.05, 3)
assert all(frases[i]['ini'] < frases[i + 1]['ini'] for i in range(len(frases) - 1))
json.dump({'total': total, 'frases': frases}, open(f'{saida}/linha.json', 'w', encoding='utf8'), ensure_ascii=False, indent=1)
print(len(frases), 'frases,', total, 's')
