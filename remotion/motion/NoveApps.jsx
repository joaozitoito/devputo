// "9 apps pagos com versão grátis no GitHub" — explicador em motion neon.
// Placar da "conta do mês" no topo: começa em R$ 1.767 e cai a cada troca até zerar.
// linha = { total, frases: [{ texto, ini, fim, palavras: [{ w, ini, fim }] }] } (estudio/linha-do-tempo.py)
import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { Anel, Card, Carimbo, cl, entra, Fundo, Legenda, LIMA, Manchete, MONO, Polvo, pop, Rotulo, SANS, Selo, suave, Titulo, VERM } from './kit.jsx';
import { Final, quando } from './Estagiario.jsx';

const FPS = 30;
const ANTON = '"Anton", Impact, sans-serif';
// estrelas: números do carrossel de 23/11/2026 (o GitHub não abre daqui), por isso arredondadas na tela
// f = frases da cena; w = palavra que dispara a troca
export const APPS = [
  { pago: 'Notion', preco: 58, livre: 'AppFlowy', repo: 'AppFlowy-IO/AppFlowy', est: 79, diz: 'Nota, doc e wiki com IA rodando local', tags: ['AGPL-3.0', 'IA local'], f: [5, 6], w: 'appflowy', cor: '#8b6cff' },
  { pago: 'Calendly', preco: 58, livre: 'Cal.com', repo: 'calcom/cal.com', est: 50, diz: 'Link de agenda no teu domínio', tags: ['MIT', 'Google + Outlook'], f: [7], w: 'calcom', cor: '#e8e8e8' },
  { pago: 'Asana', preco: 78, livre: 'OpenProject', repo: 'opf/openproject', est: 17, diz: 'Projeto, Gantt e quadro, sem cobrar por usuário', tags: ['GPL-3.0', 'teu servidor'], f: [8], w: 'openproject', cor: '#3d8bff' },
  { pago: 'Wispr Flow', preco: 87, livre: 'OpenWhispr', repo: 'OpenWhispr/openwhispr', est: 11, diz: 'Tu fala, ele digita em qualquer app', tags: ['MIT', 'offline'], f: [9, 10], w: 'openwhispr', cor: '#4ad6c4' },
  { pago: 'Loom', preco: 104, livre: 'Cap', repo: 'CapSoftware/Cap', est: 25, diz: 'Grava tela e câmera, já sai o link', tags: ['Mac', 'Windows'], f: [11], w: 'cap', cor: '#5b8cff' },
  { pago: 'ElevenLabs', preco: 127, livre: 'VoiceStudio', repo: 'debpalash/VoiceStudio', est: 112, diz: 'Clona voz offline, sem crédito', tags: ['AGPL-3.0', 'tudo local'], f: [12, 13], w: 'voicestudio', cor: '#ff6b5b' },
  { pago: 'Intercom', preco: 168, livre: 'Chatwoot', repo: 'chatwoot/chatwoot', est: 40, diz: 'Site, WhatsApp, Insta e e-mail numa caixa', tags: ['MIT', 'atendimento'], f: [14], w: 'chatwoot', cor: '#2f8cff' },
  { pago: 'Higgsfield', preco: 283, livre: 'Open Generative AI', repo: 'Anil-matcha/Open-Generative-AI', est: 35, diz: '800+ modelos de imagem e vídeo', tags: ['MIT', '800+ modelos'], f: [15], w: 'open', cor: '#ff8a3d' },
  { pago: 'Semrush', preco: 804, livre: 'OpenSEO', repo: 'every-app/open-seo', est: 28, diz: 'Posição no Google, backlink e auditoria', tags: ['MIT', 'SEO'], f: [16, 17], w: 'openseo', cor: '#c4f24a' },
];
const TOTAL = APPS.reduce((a, b) => a + b.preco, 0);
const brl = (v) => 'R$ ' + Math.round(v).toLocaleString('pt-BR');

export function sonsNoveApps(linha) {
  const F = linha.frases, W = quando(linha);
  const s = [];
  F.forEach((f, i) => s.push([f.ini - 0.12, i % 2 ? 'swish' : 'whoosh', 0.36]));
  APPS.forEach((a, i) => s.push([W(1, 'somei') + 0.4 + i * 0.22, 'toc', 0.3]));
  s.push([W(2, 'mes'), 'sub', 0.6], [W(3, 'cem'), 'sub', 0.5], [W(16, 'oitocentos'), 'sub', 0.7], [W(18, 'conta'), 'sub', 0.7], [W(2, 'mes'), 'soco', 0.45], [W(3, 'cem'), 'impacto', 0.45], [W(4, 'bora'), 'riser', 0.3]);
  APPS.forEach((a) => { const q = W(a.f.includes(17) ? 17 : a.f[0], a.w); s.push([q - 0.05, 'crack', 0.35], [q + 0.3, 'whoosh', 0.3], [q + 0.62, 'moeda', 0.45], [q + 0.6, 'pop', 0.3], [q + 0.9, 'swish', 0.25]); });
  s.push([W(13, 'pago'), 'erro', 0.35]);
  // o golpe do mais caro: riser, trilha some, soco no preço
  const q804 = W(16, 'oitocentos');
  s.push([q804 - 0.9, 'riser', 0.35], [q804 - 0.5, '_mudo', 0], [q804, 'soco', 0.55], [q804, 'impacto', 0.4]);
  const qZ = W(18, 'conta');
  s.push([qZ - 0.8, 'riser', 0.3], [qZ - 0.45, '_mudo', 0], [qZ, 'impacto', 0.5], [qZ + 0.05, 'brilho', 0.45]);
  s.push([W(19, 'nove'), 'teclado', 0.3], [W(19, 'links'), 'pop', 0.35]);
  s.push([linha.total + 1.25, 'toc', 0.5], [linha.total + 1.3, 'brilho', 0.4]);
  return s;
}

// placar: R$ 1.767 descendo a cada troca (rola o número em 0,5 s)
const DESCONTA = 0.6;
function Placar({ t, trocas, k, pulso }) {
  if (k <= 0) return null;
  let v = TOTAL;
  APPS.forEach((a, i) => { v -= a.preco * suave(cl((t - trocas[i] - DESCONTA) / 0.5)); });
  const zero = v < 0.5;
  const ultimo = trocas.map((q) => q + DESCONTA).filter((q) => q <= t).pop();
  const bate = ultimo !== undefined && t - ultimo < 0.3 ? 1 - (t - ultimo) / 0.3 : 0;
  return <div style={{ position: 'absolute', top: 230, width: '100%', display: 'flex', justifyContent: 'center', ...entra(k) }}>
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 18, padding: '10px 26px', borderRadius: 14, background: '#0b0d0bdd', border: `2px solid ${zero ? LIMA : VERM}`, boxShadow: `0 0 ${24 + bate * 40 + pulso * 20}px ${zero ? LIMA : VERM}88`, transform: `scale(${1 + bate * 0.08})` }}>
      <span style={{ fontFamily: MONO, fontSize: 22, letterSpacing: 3, color: '#aaa' }}>CONTA DO MÊS</span>
      <span style={{ fontFamily: ANTON, fontSize: 64, color: zero ? LIMA : 'white' }}>{brl(Math.max(0, v))}</span>
    </div>
  </div>;
}

// a troca: card do pago (preço riscado) em cima, card do grátis entra embaixo com estrelas rolando
function Troca({ a, n, k, kT, t, extra }) {
  const risca = suave(cl(kT / 0.3));
  const voa = suave(cl((kT - 0.3) / 0.35)); // pago encolhe e voa pro placar
  const sobe = suave(cl((kT - 0.6) / 0.5)); // grátis sobe pro lugar do pago
  const entraG = suave(cl(kT / 0.45));
  const est = Math.round(a.est * suave(cl((kT - 0.3) / 1.0)));
  const yG = 760 - 250 * sobe;
  return <>
    <div style={{ position: 'absolute', top: 1330, left: 70, fontFamily: ANTON, fontSize: 170, color: '#ffffff10', transform: `translateX(${(1 - suave(cl(k / 0.6))) * -200}px)` }}>{String(n + 1).padStart(2, '0')}<span style={{ fontSize: 70 }}>/09</span></div>
    {voa < 1 ? <div style={{ position: 'absolute', inset: 0, transform: `translateY(${-230 * voa}px) scale(${1 - 0.7 * voa})`, transformOrigin: '50% 300px', opacity: 1 - voa }}>
      <Card y={470} k={k} cor={VERM} style={{ padding: '22px 30px', transform: `translateX(${(1 - suave(cl(k / 0.5))) * 700}px) rotate(${(1 - suave(cl(k / 0.5))) * 8}deg)` }}>
        <Rotulo cor={VERM}>pago · todo mês</Rotulo>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', position: 'relative' }}>
          <Titulo size={64}>{a.pago}</Titulo>
          <span style={{ fontFamily: ANTON, fontSize: 70, color: VERM }}>{brl(a.preco)}</span>
          <div style={{ position: 'absolute', left: -10, top: '50%', height: 9, width: `${risca * 104}%`, background: VERM, boxShadow: `0 0 16px ${VERM}`, transform: 'rotate(-2deg)' }} />
        </div>
      </Card>
    </div> : null}
    {kT > 0 ? <div style={{ position: 'absolute', inset: 0, perspective: 1400 }}>
      <div style={{ position: 'absolute', inset: 0, transform: `translateY(${(1 - entraG) * 700 + (yG - 760)}px) rotateX(${(1 - entraG) * 40}deg)`, transformOrigin: '50% 900px', opacity: entraG }}>
        <Card y={760} k={1} style={{ padding: '26px 30px' }} brilho={1 + 0.8 * Math.max(0, 1 - kT / 0.8)}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Rotulo>github · grátis</Rotulo>
            <span style={{ fontFamily: MONO, fontWeight: 700, fontSize: 32, color: '#ffd45c' }}>★ {est} mil</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 22, marginTop: 6 }}>
            <div style={{ width: 96, height: 96, borderRadius: 24, background: a.cor, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: ANTON, fontSize: 58, color: '#111', transform: `scale(${pop(kT - 0.15)}) rotate(${(1 - suave(cl(kT / 0.5))) * -30}deg)` }}>{a.livre[0]}</div>
            <div><Titulo size={a.livre.length > 12 ? 54 : 70}>{a.livre}</Titulo><div style={{ fontFamily: MONO, fontSize: 24, color: '#8f978d' }}>github.com/{a.repo}</div></div>
          </div>
          <div style={{ fontFamily: SANS, fontSize: 36, color: '#ddd', marginTop: 18 }}>{a.diz}</div>
          <div style={{ display: 'flex', gap: 12, marginTop: 18, flexWrap: 'wrap' }}>
            {a.tags.map((g, i) => <Selo key={g} k={kT - 0.5 - i * 0.12} cor="#2a2f29" style={{ color: '#cfd6cc' }}>{g}</Selo>)}
            <Selo k={kT - 0.8}>GRÁTIS · R$ 0</Selo>
          </div>
          {/* brilho passando pelo card quando ele chega */}
          <div style={{ position: 'absolute', inset: 0, borderRadius: 22, overflow: 'hidden', pointerEvents: 'none' }}><div style={{ position: 'absolute', top: -50, bottom: -50, width: 160, left: -200 + 1400 * cl((kT - 0.4) / 0.7), background: 'linear-gradient(90deg, transparent, rgba(255,255,255,.22), transparent)', transform: 'skewX(-18deg)' }} /></div>
        </Card>
      </div>
    </div> : null}
    <Confete k={kT - 0.6} x={540} y={640} />
    {kT > 0.9 && !extra ? <div style={{ position: 'absolute', top: 1150 - 40 * suave(cl((kT - 0.9) / 0.8)), width: '100%', textAlign: 'center', opacity: suave(cl((kT - 0.9) / 0.25)) }}>
      <div style={{ fontFamily: ANTON, fontSize: 130, color: LIMA, textShadow: `0 0 50px ${LIMA}99`, transform: `scale(${pop(kT - 0.9)}) rotate(-3deg)` }}>−{brl(a.preco)}<span style={{ fontSize: 60 }}>/mês</span></div>
    </div> : null}
    {extra}
  </>;
}

// estouro de quadradinhos (pixel) com gravidade
function Confete({ k, x, y }) {
  if (k <= 0 || k > 1.4) return null;
  return <>{Array.from({ length: 26 }, (_, i) => {
    const ang = (i * 137.5) * Math.PI / 180, vel = 520 + ((i * 53) % 400);
    const px = x + Math.cos(ang) * vel * k, py = y + Math.sin(ang) * vel * k * 0.8 + 900 * k * k;
    return <div key={i} style={{ position: 'absolute', left: px, top: py, width: 18, height: 18, background: i % 3 ? LIMA : 'white', opacity: 1 - k / 1.4, transform: `rotate(${k * 400 + i * 20}deg)`, boxShadow: `0 0 10px ${LIMA}` }} />;
  })}</>;
}

export const NoveApps = ({ linha }) => {
  const t = useCurrentFrame() / FPS;
  const F = linha.frases, W = quando(linha);
  const pulso = linha.pulso ? linha.pulso[Math.min(linha.pulso.length - 1, Math.round(t * FPS))] : 0;
  const ini = (i) => (F[i] ? F[i].ini - 0.08 : 1e9);
  const k = (x) => t - x;
  const fimVideo = linha.total + 0.35;
  const trocas = APPS.map((a) => W(a.f.includes(17) ? 17 : a.f[0], a.w));
  // cenas: frases que viram uma cena só (a troca segura a tela durante as frases dela)
  const cenas = [[0], [1], [2], [3], [4], ...APPS.map((a) => a.f.includes(17) ? [16] : a.f), [17], [18], [19]];
  const cenaIni = cenas.map((c) => ini(c[0]));
  const cena = cenaIni.findLastIndex((q) => t >= q);

  const cenaDe = (c) => {
    const ki = k(cenaIni[c]);
    const f0 = cenas[c][0];
    if (f0 === 0) {
      const kN = k(0.05);
      return [<>
        <div style={{ position: 'absolute', top: 560, width: '100%', textAlign: 'center', ...entra(kN) }}>
          <div style={{ fontFamily: ANTON, fontSize: 230, color: VERM, lineHeight: 1, textShadow: `0 0 60px ${VERM}88, ${Math.sin(t * 40) * 6 * Math.max(0, 1 - kN)}px 0 0 #00e5ff` }}>{brl(1767 * suave(cl(kN / 0.9)))}</div>
          <div style={{ fontFamily: MONO, fontSize: 40, letterSpacing: 6, color: '#bbb' }}>POR MÊS EM ASSINATURA</div>
        </div>
        <Card y={1060} x={190} w={700} k={k(W(0, 'github'))} style={{ padding: '18px 26px', textAlign: 'center' }}>
          <Titulo size={46}>e tudo tem versão <span style={{ color: LIMA }}>grátis</span> ✓</Titulo>
        </Card>
      </>, ['TU PAGA ISSO?', ki, VERM]];
    }
    if (f0 === 1 || f0 === 2) {
      const kS = k(W(1, 'somei'));
      const kM = f0 === 2 ? ki : -1;
      return [<>
        <div style={{ position: 'absolute', top: 400, left: 60, width: 960, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 18 }}>
          {APPS.map((a, i) => { const kk = kS - 0.4 - i * 0.22; const ee = suave(cl(kk / 0.4)), dx = ((i % 3) - 1) * 600 || 600, dy = (Math.floor(i / 3) - 1) * 500; return <div key={a.pago} style={{ padding: '22px 16px', borderRadius: 18, border: `2px solid ${kk > 0 ? VERM : '#222'}`, background: '#120c0d', textAlign: 'center', opacity: kk > 0 ? 1 : 0, transform: `translate(${(1 - ee) * dx}px, ${(1 - ee) * dy}px) rotate(${(1 - ee) * (i % 2 ? 25 : -25)}deg) scale(${0.6 + 0.4 * ee})`, boxShadow: `0 0 ${20 * Math.max(0, 1 - kk)}px ${VERM}` }}>
            <div style={{ fontFamily: SANS, fontWeight: 800, fontSize: 36, color: 'white' }}>{a.pago}</div>
            <div style={{ fontFamily: ANTON, fontSize: 48, color: VERM }}>{brl(a.preco)}</div>
          </div>; })}
        </div>
        <div style={{ position: 'absolute', top: 1110, width: '100%', textAlign: 'center' }}>
          <div style={{ fontFamily: MONO, fontSize: 34, letterSpacing: 5, color: '#aaa' }}>SOMANDO TUDO</div>
          <div style={{ fontFamily: ANTON, fontSize: 150, color: 'white' }}>{brl(TOTAL * suave(cl((kS - 0.4) / 2.6)))}</div>
        </div>
        <Carimbo texto="POR MÊS" k={kM} y={760} size={120} />
        <Anel k={kM} y={760} cor={VERM} />
      </>, ['9 ASSINATURAS', k(cenaIni[1]), VERM]];
    }
    if (f0 === 3) {
      const kC = k(W(3, 'cem'));
      return [<>
        <div style={{ position: 'absolute', top: 520, width: '100%', textAlign: 'center' }}>
          <div style={{ fontFamily: MONO, fontSize: 40, letterSpacing: 6, color: '#aaa', ...entra(ki) }}>EM 5 ANOS</div>
          <div style={{ fontFamily: ANTON, fontSize: 210, color: VERM, textShadow: `0 0 70px ${VERM}`, transform: `scale(${1 + 0.1 * Math.max(0, 1 - kC / 0.3) * (kC > 0)})` }}>{brl(106020 * suave(cl((ki + 0.2) / 1.3)))}</div>
          <div style={{ marginTop: 20 }}><Selo k={kC} cor={VERM}>60 BOLETOS SEGUIDOS</Selo></div>
        </div>
      </>, ['A CONTA', ki, VERM]];
    }
    if (f0 === 4) {
      return [<>
        <div style={{ position: 'absolute', top: 600, width: '100%', textAlign: 'center', transform: `scale(${pop(ki)})` }}>
          <div style={{ fontFamily: ANTON, fontSize: 200, color: LIMA, lineHeight: 0.95, textShadow: `0 0 60px ${LIMA}aa` }}>BORA<br />TROCAR</div>
        </div>
        <div style={{ position: 'absolute', top: 1120, width: '100%', display: 'flex', justifyContent: 'center', gap: 30, fontFamily: MONO, fontSize: 40, color: '#ddd', ...entra(ki - 0.3) }}>
          <span style={{ color: VERM }}>pago</span><span style={{ color: LIMA, transform: `translateX(${Math.sin(t * 8) * 10}px)` }}>→</span><span style={{ color: LIMA }}>github</span>
        </div>
      </>, null];
    }
    const n = c - 5;
    if (n >= 0 && n < 9) {
      const a = APPS[n];
      let extra = null;
      if (a.pago === 'ElevenLabs') {
        const kJ = k(ini(13));
        extra = kJ > 0 ? <>
          <div style={{ position: 'absolute', top: 1180, left: 120, ...entra(kJ) }}><Polvo t={t} px={14} falando={0} /></div>
          <div style={{ position: 'absolute', top: 1220, left: 440, ...entra(kJ - 0.2) }}>
            <div style={{ fontFamily: SANS, fontWeight: 800, fontSize: 40, background: 'white', color: '#111', padding: '16px 26px', borderRadius: 22, borderBottomLeftRadius: 4 }}>essa voz? é do pago 😅</div>
            <div style={{ marginTop: 14 }}><Selo k={k(W(13, 'pago'))} cor={VERM}><span style={{ opacity: Math.floor(t * 2) % 2 ? 1 : 0.3 }}>●</span> REC · ELEVENLABS</Selo></div>
          </div>
        </> : null;
      }
      if (a.pago === 'Intercom') {
        extra = <div style={{ position: 'absolute', top: 1260, width: '100%', display: 'flex', justifyContent: 'center', gap: 16 }}>
          {[['whatsapp', 'WhatsApp'], ['insta', 'Insta'], ['email', 'E-mail']].map(([p, nome]) => <Selo key={p} k={k(W(14, p))} cor="#1f6feb" style={{ fontSize: 30, color: 'white' }}>{nome}</Selo>)}
        </div>;
      }
      if (a.pago === 'Semrush') {
        const q = W(16, 'oitocentos');
        const kT = k(trocas[8]);
        return [<>
          <Troca a={a} n={n} k={ki} kT={kT} t={t} />
          <Carimbo texto="R$ 804/MÊS" sub="O MAIS CARO" k={k(q)} y={kT > 0 ? -400 : 940} size={110} />
          <Anel k={k(q)} y={940} cor={VERM} />
        </>, [kT > 0 ? 'DE GRAÇA' : 'O MAIS CARO', ki, kT > 0 ? LIMA : VERM]];
      }
      return [<Troca a={a} n={n} k={ki} kT={k(trocas[n])} t={t} extra={extra} />, [`TROCA ${n + 1}/9`, ki]];
    }
    if (f0 === 17) return cenaDe(c - 1); // OpenSEO continua na cena do Semrush
    if (f0 === 18) {
      const kZ = k(W(18, 'conta'));
      return [<>
        <div style={{ position: 'absolute', top: 560, width: '100%', textAlign: 'center', transform: `scale(${pop(kZ)})` }}>
          <div style={{ fontFamily: MONO, fontSize: 44, letterSpacing: 6, color: '#aaa' }}>CONTA DO MÊS</div>
          <div style={{ fontFamily: ANTON, fontSize: 300, color: LIMA, lineHeight: 1, textShadow: `0 0 90px ${LIMA}` }}>R$ 0</div>
        </div>
        <Anel k={kZ} y={760} r={420} />
        <Anel k={kZ - 0.15} y={760} r={300} />
        {APPS.map((a, i) => { const ang = (i / 9) * Math.PI * 2 + t * 0.6; const r = 330 + 40 * Math.sin(t * 2 + i); return <div key={a.livre} style={{ position: 'absolute', left: 540 + Math.cos(ang) * r, top: 760 + Math.sin(ang) * r * 1.25, transform: 'translate(-50%,-50%)', ...entra(kZ - 0.2 - i * 0.06) }}><Selo k={1} cor="#1b2a10" style={{ color: LIMA, fontSize: 24 }}>{a.livre}</Selo></div>; })}
      </>, ['ZERADA', kZ]];
    }
    if (f0 === 19) {
      const kN = k(W(19, 'nove'));
      const kL = k(W(19, 'links'));
      return [<>
        <Card y={420} k={ki} style={{ padding: '20px 26px' }}>
          <Rotulo>comentários</Rotulo>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginTop: 10, padding: '14px 18px', borderRadius: 14, border: `2px solid ${LIMA}` }}>
            <div style={{ flex: 1, fontFamily: SANS, fontWeight: 800, fontSize: 48, color: 'white' }}>{'NOVE'.slice(0, Math.floor(cl(kN / 0.45) * 4))}<span style={{ opacity: Math.floor(t * 3) % 2, color: LIMA }}>|</span></div>
            <Selo k={kN - 0.5}>ENVIAR ➤</Selo>
          </div>
        </Card>
        <Card y={700} k={kL - 0.2} style={{ padding: '22px 26px' }}>
          <div style={{ fontFamily: SANS, fontSize: 32, color: '#ddd', marginBottom: 10 }}>📩 aqui os 9 + como instalar:</div>
          {APPS.map((a, i) => kL - i * 0.12 > 0 ? <div key={a.livre} style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 4px', borderBottom: '1px solid #222', fontFamily: MONO, fontSize: 26, color: 'white', ...entra(kL - i * 0.12, 12) }}><span>🔗 {a.livre}</span><span style={{ color: LIMA }}>✓</span></div> : null)}
        </Card>
      </>, ['COMENTA NOVE', ki]];
    }
    return [null, null];
  };

  const c = Math.max(0, cena);
  const [conteudo, manchete] = cenaDe(c);
  const kT = k(cenaIni[c]);
  const TROCA = 0.45;
  const e = suave(cl(kT / TROCA));
  // a cena 17 (OpenSEO) é a mesma tela do Semrush: sem transição entre elas
  const mesma = cenas[c][0] === 17;
  const saindo = c > 0 && kT < TROCA && !mesma ? cenaDe(c - 1)[0] : null;
  const whip = c > 5 && c <= 13;

  // câmera: igual à do estagiário (push-in por cena, soco de zoom + tremida nos impactos)
  const impactos = sonsNoveApps(linha).filter(([, som]) => ['impacto', 'soco', 'crack'].includes(som)).map(([q]) => q);
  const ultimo = impactos.filter((q) => q <= t).pop();
  const dI = ultimo === undefined ? 9 : t - ultimo;
  const soco = dI < 0.5 ? Math.exp(-dI * 9) : 0;
  const camera = `translate(${Math.sin(t * 0.7) * 6 + (soco ? Math.sin(t * 90) * 16 * soco : 0)}px, ${soco ? Math.cos(t * 77) * 12 * soco : 0}px) scale(${1.03 + 0.03 * suave(cl(kT / 4)) + 0.07 * soco + 0.012 * pulso}) rotate(${soco * Math.sin(t * 60)}deg)`;

  const fala = F.find((f) => t >= f.ini - 0.03 && t <= f.fim + 0.25);
  return (
    <AbsoluteFill style={{ background: '#050605', overflow: 'hidden' }}>
      <Fundo t={t} pulso={pulso} />
      <AbsoluteFill style={{ transform: camera, transformOrigin: '50% 40%' }}>
        {saindo ? <AbsoluteFill style={whip ? { transform: `translateX(${-1080 * e}px)`, filter: `blur(${18 * Math.sin(e * Math.PI)}px)` } : { opacity: 1 - e, transform: `scale(${1 - 0.08 * e})`, filter: `blur(${10 * e}px)` }}>{saindo}</AbsoluteFill> : null}
        {t >= fimVideo ? null : <AbsoluteFill style={saindo ? (whip ? { transform: `translateX(${1080 * (1 - e)}px)`, filter: `blur(${18 * Math.sin(e * Math.PI)}px)` } : { opacity: e, transform: `scale(${1.06 - 0.06 * e})` }) : undefined}>{conteudo}</AbsoluteFill>}
      </AbsoluteFill>
      {soco > 0 ? <AbsoluteFill style={{ background: 'white', opacity: soco * 0.5, mixBlendMode: 'overlay' }} /> : null}
      {t < fimVideo && cenas[c][0] < 18 ? <Placar t={t} trocas={trocas} k={k(W(1, 'somei'))} pulso={pulso} /> : null}
      {manchete && t < fimVideo ? <Manchete texto={manchete[0]} k={manchete[1]} cor={manchete[2]} /> : null}
      {t < fimVideo ? <Legenda frase={fala} t={t} /> : null}
      {t >= fimVideo ? <Final k={k(fimVideo)} /> : null}
    </AbsoluteFill>
  );
};
