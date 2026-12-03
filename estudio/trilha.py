# Monta a trilha (3 faixas phonk emendadas, some nos cues '_mudo') e mede o kick dela quadro a quadro,
# gravando linha['pulso'] (0..1 por quadro a 30 fps) pra composição pulsar junto com a música.
# uso: python3 trilha.py cues.json total_s saida.wav linha.json
import json, subprocess, sys
import numpy as np
cues, total, saida, arq_linha = json.load(open(sys.argv[1])), float(sys.argv[2]), sys.argv[3], sys.argv[4]
PUB = '/home/claude/devputo/public'
faixas = ['devputo_phonk1', 'devputo_phonk3', 'devputo_phonk2'] * 3
ins = []
for f in faixas: ins += ['-i', f'{PUB}/musica/{f}.mp3']
mudos = [c[0] for c in cues if c[1] == '_mudo']
vol_mudo = '*'.join(f'(1-between(t,{q:.2f},{q + 0.55:.2f}))' for q in mudos) or '1'
filtros, cadeia = [], '[0]'
for i in range(1, len(faixas)):
    fim = i == len(faixas) - 1
    filtros.append(f'{cadeia}[{i}]acrossfade=d=0.6' + ('[x]' if fim else f'[x{i}]'))
    cadeia = f'[x{i}]'
filtros.append(f"[x]aresample=44100,atrim=0:{total},volume='{vol_mudo}':eval=frame,afade=t=out:st={total - 1.5}:d=1.5[m]")
subprocess.run(['ffmpeg', '-v', 'error', '-y', *ins, '-filter_complex', ';'.join(filtros), '-map', '[m]', '-ac', '1', saida], check=True)

# kick: grave (<120 Hz), energia por quadro, só o que sobe acima da média recente, com decaimento
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', saida, '-af', 'lowpass=f=120,lowpass=f=120', '-ac', '1', '-ar', '3000', '-f', 'f32le', '-'], capture_output=True, check=True).stdout
x = np.frombuffer(raw, dtype=np.float32)
n = int(total * 30); w = 100  # 3000 Hz / 30 fps
e = np.array([np.sqrt(np.mean(x[i * w:(i + 1) * w] ** 2)) if i * w < len(x) else 0 for i in range(n)])
media = np.convolve(e, np.ones(8) / 8, mode='same')
on = np.maximum(0, e - media)
on = on / (np.percentile(on, 97) or 1)
p, v = [], 0.0
for o in on: v = max(min(1.0, float(o)), v * 0.8); p.append(round(v, 3))
linha = json.load(open(arq_linha, encoding='utf8'))
linha['pulso'] = p
json.dump(linha, open(arq_linha, 'w', encoding='utf8'), ensure_ascii=False)
batidas = sum(1 for i in range(1, n) if p[i] > 0.6 and p[i - 1] <= 0.6)
assert batidas > total, f'só {batidas} batidas detectadas em {total} s'
print('trilha ok,', batidas, 'batidas em', total, 's')
