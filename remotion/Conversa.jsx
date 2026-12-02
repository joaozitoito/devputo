import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { loadFont } from '@remotion/google-fonts/JetBrainsMono';

// Conversa com a IA em motion: as mensagens do dev entram com um soco, a IA mostra
// "digitando..." e escreve letra por letra. Genérica (sem marca de nenhum app de verdade).
const { fontFamily: MONO } = loadFont('normal', { weights: ['400', '700'], subsets: ['latin', 'latin-ext'] });
const PAPEL = '#f2f0ea';
const VERMELHO = '#E0201B';

const Pontinhos = ({ frame, cor = PAPEL }) => (
  <div style={{ display: 'flex', gap: 10, padding: '6px 4px' }}>
    {[0, 1, 2].map((i) => (
      <div key={i} style={{ width: 16, height: 16, borderRadius: 8, background: cor, opacity: 0.35 + 0.65 * Math.max(0, Math.sin((frame - i * 4) / 4)) }} />
    ))}
  </div>
);

export const Conversa = ({ cena }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const mensagens = (cena.mensagens ?? []).slice(0, 5);
  const nomeIa = cena.nome_ia ?? 'IA';

  // Divide o tempo da fala: cada mensagem ganha uma fatia proporcional ao tamanho do texto.
  const util = Math.max(durationInFrames * 0.85, mensagens.length * 10);
  const pesos = mensagens.map((m) => 8 + String(m.texto ?? '').length * ((m.de ?? 'eu') === 'eu' ? 0.2 : 0.6));
  const soma = pesos.reduce((s, p) => s + p, 0) || 1;
  let acumulado = 0;
  const tempos = pesos.map((p) => {
    const ini = acumulado;
    acumulado += (p / soma) * util;
    return { ini, fim: acumulado };
  });

  // cada mensagem: quanto já apareceu
  const estados = mensagens.map((m, i) => {
    const { ini, fim } = tempos[i];
    const eu = ['eu', 'dev'].includes(m.de ?? 'eu');
    const nome = eu ? 'você' : (m.de && m.de !== 'ia' ? m.de : null);
    const texto = String(m.texto ?? '');
    const local = frame - ini;
    const entrada = spring({ frame: local, fps, config: { damping: 14, stiffness: 220 } });
    const digitando = !eu && local < 8;
    const letras = eu ? texto.length : Math.round(interpolate(local, [8, Math.max(9, (fim - ini) * 0.8)], [0, texto.length], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }));
    return { m, eu, nome, texto, visivel: texto.slice(0, letras), digitando, entrada, aparece: frame >= ini, cursor: !eu && letras < texto.length && Math.floor(frame / 6) % 2 === 0, indice: i };
  });
  // visual: o roteiro pode pedir ("visual"); senão sorteia pelo texto (cada conversa sai diferente)
  const semente = String(mensagens[0]?.texto ?? '').split('').reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  // o chat escuro antigo só sai se o roteiro pedir ("visual": "escuro"); o sorteio usa os novos
  const SORTEIO = ['claro', 'terminal', 'notificacao'];
  const visual = VISUAIS.includes(cena.visual) ? cena.visual : SORTEIO[semente % SORTEIO.length];
  const props = { estados, nomeIa, frame };
  if (visual === 'claro') return <ConversaClara {...props} />;
  if (visual === 'terminal') return <ConversaTerminal {...props} />;
  if (visual === 'notificacao') return <ConversaNotificacao {...props} />;
  return <ConversaEscura {...props} />;
};

const VISUAIS = ['escuro', 'claro', 'terminal', 'notificacao'];

// 1. o de sempre: chat escuro
const ConversaEscura = ({ estados, nomeIa, frame }) => (
    <AbsoluteFill style={{ backgroundColor: '#101010', padding: '70px 44px 40px', fontFamily: MONO }}>
      <div style={{ color: PAPEL, opacity: 0.55, fontSize: 26, borderBottom: '2px solid #333', paddingBottom: 18, marginBottom: 28 }}>
        ● chat com {nomeIa.toLowerCase()}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 26, justifyContent: 'flex-end', flex: 1, overflow: 'hidden' }}>
        {estados.filter((e) => e.aparece).map(({ eu, nome, visivel, digitando, entrada, cursor, indice }) => (
          <div key={indice} style={{ alignSelf: eu ? 'flex-end' : 'flex-start', maxWidth: '84%', transform: `translateY(${(1 - entrada) * 40}px) scale(${0.9 + 0.1 * entrada})`, opacity: entrada }}>
            {!eu ? <div style={{ color: VERMELHO, fontSize: 22, fontWeight: 700, marginBottom: 8 }}>{nome ?? nomeIa}</div> : null}
            <div style={{ fontSize: 40, lineHeight: 1.3, padding: '20px 26px', borderRadius: eu ? '26px 26px 6px 26px' : '26px 26px 26px 6px', background: eu ? PAPEL : '#2a2a2a', color: eu ? '#111' : PAPEL, whiteSpace: 'pre-wrap' }}>
              {digitando ? <Pontinhos frame={frame} /> : <>{visivel}{cursor ? '▍' : ''}</>}
            </div>
          </div>
        ))}
      </div>
    </AbsoluteFill>
);

// 2. app de mensagem claro: cabeçalho com avatar, balões azuis, "online"
const ConversaClara = ({ estados, nomeIa, frame }) => (
  <AbsoluteFill style={{ backgroundColor: '#eef1f6', fontFamily: 'Helvetica, Arial, sans-serif' }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 20, padding: '40px 36px 24px', background: 'white', borderBottom: '2px solid #dde2ea' }}>
      <div style={{ width: 74, height: 74, borderRadius: 37, background: 'linear-gradient(135deg,#7a5cff,#ff8a3c)', color: 'white', fontSize: 36, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{nomeIa[0]}</div>
      <div><div style={{ fontSize: 36, fontWeight: 800, color: '#111' }}>{nomeIa}</div><div style={{ fontSize: 24, color: '#2bb673' }}>{estados.some((e) => e.digitando) ? 'digitando...' : 'online'}</div></div>
    </div>
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, justifyContent: 'flex-end', padding: '30px 34px', position: 'absolute', inset: '140px 0 0 0' }}>
      {estados.filter((e) => e.aparece).map(({ eu, visivel, digitando, entrada, cursor, indice }) => (
        <div key={indice} style={{ alignSelf: eu ? 'flex-end' : 'flex-start', maxWidth: '80%', transform: `scale(${0.6 + 0.4 * entrada})`, transformOrigin: eu ? 'right bottom' : 'left bottom', opacity: entrada,
          fontSize: 50, lineHeight: 1.25, padding: '20px 28px', borderRadius: 32, background: eu ? '#2f7dff' : 'white', color: eu ? 'white' : '#111', boxShadow: '0 4px 10px rgba(0,0,0,0.08)', whiteSpace: 'pre-wrap' }}>
          {digitando ? <Pontinhos frame={frame} cor="#9aa3b2" /> : <>{visivel}{cursor ? '▍' : ''}</>}
        </div>
      ))}
    </div>
  </AbsoluteFill>
);

// 3. terminal: o dev digita o pedido no prompt, a IA responde em texto corrido
const ConversaTerminal = ({ estados, nomeIa }) => (
  <AbsoluteFill style={{ backgroundColor: '#1b1b1f', fontFamily: MONO, padding: '0 0 30px' }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '22px 28px', background: '#26262c' }}>
      {['#ff5f57', '#febc2e', '#28c840'].map((c) => <div key={c} style={{ width: 20, height: 20, borderRadius: 10, background: c }} />)}
      <div style={{ marginLeft: 16, color: '#8a8a95', fontSize: 24 }}>~/projeto — {nomeIa.toLowerCase()}</div>
    </div>
    <div style={{ padding: '30px 36px', display: 'flex', flexDirection: 'column', gap: 22 }}>
      {estados.filter((e) => e.aparece).map(({ eu, visivel, digitando, entrada, cursor, indice }) => (
        <div key={indice} style={{ opacity: entrada, fontSize: 46, lineHeight: 1.3, whiteSpace: 'pre-wrap', color: eu ? '#7ee787' : '#e8e6e3',
          border: eu ? '2px solid #3a3a44' : 'none', borderRadius: 10, padding: eu ? '14px 18px' : '0 4px' }}>
          {eu ? <span style={{ color: '#ff8a3c' }}>&gt; </span> : <span style={{ color: '#ff8a3c' }}>● </span>}
          {digitando ? '...' : <>{visivel}{cursor ? '▍' : ''}</>}
        </div>
      ))}
    </div>
  </AbsoluteFill>
);

// 4. tela de bloqueio: as mensagens chegam como notificação, empilhando de cima
const ConversaNotificacao = ({ estados, nomeIa, frame }) => (
  <AbsoluteFill style={{ background: 'linear-gradient(160deg,#3b2a5c,#1a1a2e 60%,#0f2a3a)', fontFamily: 'Helvetica, Arial, sans-serif', alignItems: 'center' }}>
    <div style={{ marginTop: 50, color: 'white', fontSize: 120, fontWeight: 200, letterSpacing: -2 }}>23:{String(47 + Math.floor(frame / 120)).padStart(2, '0')}</div>
    <div style={{ color: 'rgba(255,255,255,0.7)', fontSize: 28, marginBottom: 30 }}>sexta-feira</div>
    <div style={{ width: '88%', display: 'flex', flexDirection: 'column', gap: 16 }}>
      {estados.filter((e) => e.aparece).map(({ eu, nome, visivel, digitando, entrada, indice }) => (
        <div key={indice} style={{ transform: `translateY(${(1 - entrada) * -60}px)`, opacity: entrada, background: 'rgba(255,255,255,0.82)', borderRadius: 28, padding: '20px 24px', boxShadow: '0 10px 24px rgba(0,0,0,0.25)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 24, color: '#555', marginBottom: 6 }}>
            <b>{eu ? 'você' : nome ?? nomeIa}</b><span>agora</span>
          </div>
          <div style={{ fontSize: 46, color: '#111', lineHeight: 1.2, whiteSpace: 'pre-wrap' }}>{digitando ? 'digitando...' : visivel}</div>
        </div>
      ))}
    </div>
  </AbsoluteFill>
);
