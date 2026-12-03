// "Meu Claude Code arrumou um estagiário" — explicador em motion neon (Antigravity/Gemini no Claude Code).
// linha = { total, frases: [{ texto, quem, ini, fim, palavras: [{ w, ini, fim }] }] } (estudio/linha-do-tempo.py)
import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { Mascote } from '../tres/Esquete3D.jsx';
import { Anel, Barra, BotaoGoogle, Card, Carimbo, cl, entra, Fundo, Google, IconeClaude, IconeGemini, Legenda, LIMA, Manchete, MONO, pop, ROXO, Rotulo, sai, SANS, Selo, Sub, Terminal, Titulo, VERM } from './kit.jsx';

const FPS = 30;
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w]/g, '');

// sons (segundos, nome, volume) — o mixer usa a mesma lista
export function sonsEstagiario(linha) {
  const F = linha.frases, W = quando(linha);
  const s = [];
  F.forEach((f, i) => s.push([f.ini - 0.1, 'whoosh', 0.22]));
  s.push([W(0, 'estagiario'), 'pop', 0.4], [W(1, 'google'), 'impacto', 0.35], [W(2, 'chamar'), 'swish', 0.3], [W(3, 'nome'), 'ding', 0.35], [W(4, 'ban'), 'impacto', 0.55], [W(4, 'ban'), 'glitch', 0.3]);
  ['revisar', 'cacar', 'log'].forEach((p) => s.push([W(5, p), 'pop', 0.35]));
  s.push([W(6, 'minha'), 'ding', 0.4], [W(8, 'cinco'), 'brilho', 0.35], [W(9, 'login'), 'erro', 0.4], [W(9, 'login') + 0.4, 'impacto', 0.5], [W(10, 'oficial'), 'ding', 0.35]);
  s.push([W(11, 'google') - 0.05, 'toc', 0.5], [W(12, 'gemini'), 'teclado', 0.3], [W(12, 'link'), 'pop', 0.35], [W(12, 'passo'), 'pop', 0.35], [W(13, 'estagiario'), 'pop', 0.4]);
  s.push([linha.total + 0.6, 'toc', 0.5], [linha.total + 0.65, 'brilho', 0.4]);
  return s;
}

function quando(linha) {
  return (i, palavra, n = 0) => {
    const f = linha.frases[i];
    const achou = f.palavras.filter((p) => norm(p.w).startsWith(norm(palavra)));
    return (achou[n] ?? achou[0] ?? f.palavras[0]).ini;
  };
}

export const Estagiario = ({ linha }) => {
  const t = useCurrentFrame() / FPS;
  const F = linha.frases, W = quando(linha);
  const ini = (i) => (F[i] ? F[i].ini - 0.08 : 1e9);
  const cena = F.findLastIndex((f, i) => t >= ini(i));
  const k = (x) => t - x; // segundos desde x
  const fimVideo = linha.total + 0.35;
  const frase = F.find((f) => t >= f.ini - 0.03 && t <= f.fim + 0.25);

  let conteudo = null, manchete = null;
  const c = cena < 0 ? 0 : cena;
  const ki = k(ini(c));

  if (t >= fimVideo) {
    conteudo = <Final k={k(fimVideo)} />;
  } else if (c === 0 || c === 13) {
    // dupla: Claude Code + Gemini "estagiário"
    const kE = k(W(c, 'estagiario'));
    conteudo = <>
      <div style={{ position: 'absolute', top: 520, width: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 50 }}>
        <div style={{ textAlign: 'center', ...entra(ki) }}><IconeClaude size={250} /><div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 38, color: '#e8794a', marginTop: 18 }}>Claude Code</div></div>
        <div style={{ width: 120 * sai(cl(kE / 0.3)), height: 10, borderRadius: 5, background: LIMA, boxShadow: `0 0 20px ${LIMA}` }} />
        {kE > 0 ? <div style={{ textAlign: 'center' }}><IconeGemini size={250} k={kE} /><div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 38, color: ROXO, marginTop: 18 }}>Gemini</div></div> : null}
      </div>
      {kE > 0.15 ? <div style={{ position: 'absolute', top: 470, left: 650 }}><Selo k={kE - 0.15}>ESTAGIÁRIO</Selo></div> : null}
      <Anel k={kE} x={760} y={650} r={230} />
    </>;
    manchete = c === 0 ? ['NOVIDADE', ki] : ['DE VOLTA AO COMEÇO', 0];
  } else if (c === 1) {
    const kG = k(W(1, 'google'));
    conteudo = <>
      <div style={{ position: 'absolute', top: 360, width: '100%', textAlign: 'center', ...entra(kG + 0.1) }}><Google size={150} /></div>
      <div style={{ position: 'absolute', top: 600, width: '100%', display: 'flex', justifyContent: 'center', gap: 50, opacity: 0.55 }}>
        <IconeClaude size={150} /><IconeGemini size={150} />
      </div>
      <Carimbo texto="QUEM PAGA" sub="É O GOOGLE" k={kG} cor={LIMA} y={1020} rot={-6} />
      <Anel k={kG} y={1020} r={320} />
    </>;
    manchete = ['NOVIDADE', 1];
  } else if (c === 2) {
    const kC = k(W(2, 'chamar'));
    conteudo = <>
      <Card y={420} k={ki}>
        <Rotulo>antigravity.google · termos</Rotulo>
        <Titulo size={50}>Termos do Antigravity</Titulo>
        <div style={{ marginTop: 14 }}><Selo k={k(W(2, 'mudou'))}>ATUALIZADO ESSA SEMANA</Selo></div>
        {[0.9, 0.7, 0.8].map((w, i) => <div key={i} style={{ height: 14, width: `${w * 100}%`, background: '#262b25', borderRadius: 7, marginTop: 18 }} />)}
      </Card>
      {kC > 0 ? <div style={{ position: 'absolute', top: 880, width: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 30, ...entra(kC) }}>
        <div style={{ textAlign: 'center' }}><IconeClaude size={150} /><div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 30, color: '#e8794a', marginTop: 10 }}>Claude Code</div></div>
        <div style={{ fontFamily: MONO, fontSize: 28, color: LIMA, textAlign: 'center' }}>chama<div style={{ width: 160, height: 6, marginTop: 8, background: `repeating-linear-gradient(90deg, ${LIMA} 0 16px, transparent 16px 28px)`, backgroundPositionX: `${t * 60}px` }} /></div>
        <div style={{ textAlign: 'center' }}><div style={{ width: 150, height: 150, borderRadius: 34, border: `3px solid ${LIMA}`, background: '#0b0d0b', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: `0 0 30px ${LIMA}55` }}><Google size={70} /></div><div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 30, color: 'white', marginTop: 10 }}>Antigravity</div></div>
      </div> : null}
    </>;
    manchete = ['REGRA NOVA', ki];
  } else if (c === 3) {
    const kN = k(W(3, 'nome'));
    conteudo = <Card y={540} k={ki}>
      <Rotulo>regra oficial · faq</Rotulo>
      <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 46, color: 'white', lineHeight: 1.3 }}>
        Can I use third-party software (such as <span style={{ position: 'relative', color: kN > 0 ? '#0a0d06' : 'white', background: kN > 0 ? LIMA : 'transparent', padding: '0 6px', borderRadius: 6, boxShadow: kN > 0 ? `0 0 24px ${LIMA}` : 'none' }}>Claude Code</span>, OpenClaw, or OpenCode) with my Antigravity account?
      </div>
      <div style={{ marginTop: 22, display: 'flex', alignItems: 'center', gap: 14, fontFamily: SANS, fontWeight: 700, fontSize: 38, color: LIMA, opacity: cl((ki - 0.3) / 0.2) }}>✓ Permitido</div>
      {kN > 0.1 ? <div style={{ position: 'absolute', right: 30, top: -26 }}><Selo k={kN - 0.1}>PELO NOME</Selo></div> : null}
    </Card>;
    manchete = ['REGRA NOVA', 1];
  } else if (c === 4) {
    const kB = k(W(4, 'ban'));
    conteudo = <>
      <Card y={480} k={ki} cor={VERM}>
        <Rotulo cor={VERM}>antes · termos antigos</Rotulo>
        <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 44, color: '#d8d8d8', lineHeight: 1.3, textDecoration: kB > 0 ? 'line-through' : 'none', textDecorationColor: VERM, textDecorationThickness: 5 }}>Usar o Claude Code com o Antigravity viola os termos.</div>
      </Card>
      <Carimbo texto="BAN" sub="ATÉ SEMANA PASSADA" k={kB} y={1000} size={170} />
      <Anel k={kB} y={1000} r={300} cor={VERM} />
    </>;
    manchete = ['ANTES DISSO?', ki, VERM];
  } else if (c === 5) {
    const itens = [['revisar', '</>', 'REVISA', 'o código do Claude', '✓ REVISADO', LIMA], ['cacar', '⌖', 'CAÇA BUG', 'o que passou batido', '1 BUG ACHADO', VERM], ['log', '≡', 'LÊ O LOG', '2.000 linhas', '✓ RESUMIDO', LIMA]];
    conteudo = <>
      <Terminal k={ki} y={330} h={180} titulo="Claude Code" linhas={[{ texto: '● Bash(agy -p "faz o trabalho chato")', t: 0.1, cor: LIMA }]} />
      {itens.map(([p, ic, tt, sub, selo, cor], i) => {
        const kk = k(W(5, p));
        return <Card key={i} y={560 + i * 200} k={kk} style={{ padding: '22px 26px' }} brilho={0.6}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
            <div style={{ width: 84, height: 84, borderRadius: 18, border: `2px solid ${LIMA}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: MONO, fontSize: 38, color: LIMA }}>{ic}</div>
            <div style={{ flex: 1 }}><div style={{ fontFamily: MONO, fontSize: 20, color: LIMA, letterSpacing: 3 }}>● PEDIDO {i + 1}/3</div><Titulo size={46}>{tt}</Titulo><Sub>{sub}</Sub></div>
            <Selo k={kk - 0.35} cor={cor}>{selo}</Selo>
          </div>
        </Card>;
      })}
    </>;
    manchete = ['NA PRÁTICA', ki];
  } else if (c === 6) {
    const kM = k(W(6, 'minha'));
    const kG = k(W(6, 'gasta'));
    conteudo = <>
      <Card y={330} k={ki} style={{ padding: '22px 30px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}><div><Rotulo>cota do google</Rotulo><Titulo size={42}>Gemini · Antigravity</Titulo></div><span style={{ fontSize: 50, color: ROXO }}>✦</span></div>
        <Barra de={100} ate={58} k={kG} cor={ROXO} />
      </Card>
      <Card y={600} k={ki - 0.1} style={{ padding: '22px 30px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><div><Rotulo>cota do teu claude</Rotulo><Titulo size={42}>Claude Code</Titulo></div><Selo k={kM}>POUPADO ✓</Selo></div>
        <Barra de={100} ate={100} k={1} />
      </Card>
      {/* o clawdzinho falando */}
      <div style={{ position: 'absolute', top: 900, width: '100%', display: 'flex', justifyContent: 'center' }}>
        <div style={{ transform: `scale(${2.4 * pop(ki + 0.05)})`, transformOrigin: 'top center' }}><Mascote quem="claude" t={t} falando={t < F[6].fim} /></div>
      </div>
      <div style={{ position: 'absolute', top: 890, left: 650, ...entra(kM) }}><div style={{ fontFamily: SANS, fontWeight: 800, fontSize: 40, background: 'white', color: '#111', padding: '14px 24px', borderRadius: 22, borderBottomLeftRadius: 4 }}>não a minha 😌</div></div>
    </>;
    manchete = ['QUEM GASTA?', ki];
  } else if (c === 7) {
    const dias = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
    const kS = k(W(7, 'semana'));
    conteudo = <Card y={560} k={ki}>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}><div><Rotulo>plano grátis</Rotulo><Titulo>Renova toda semana</Titulo></div><span style={{ fontSize: 64, color: LIMA, display: 'inline-block', transform: `rotate(${t * 220}deg)` }}>↻</span></div>
      <div style={{ display: 'flex', gap: 14, marginTop: 26 }}>{dias.map((d, i) => { const on = ki > 0.25 + i * 0.12; return <div key={i} style={{ flex: 1, height: 90, borderRadius: 14, border: `2px solid ${on ? LIMA : '#2a2f29'}`, background: on ? `${LIMA}22` : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: MONO, fontWeight: 700, fontSize: 36, color: on ? LIMA : '#555' }}>{d}</div>; })}</div>
      <Barra de={12} ate={100} k={kS} />
      <div style={{ marginTop: 14 }}><Selo k={kS - 0.4}>↻ RECARGA SEMANAL</Selo></div>
    </Card>;
    manchete = ['COTA GRÁTIS', ki];
  } else if (c === 8) {
    const kC = k(W(8, 'cinco'));
    const prog = sai(cl(kC / 1.0));
    conteudo = <>
      <Card y={400} k={ki}>
        <Rotulo>meu plano</Rotulo><Titulo>Google AI Pro · estudante</Titulo>
        <div style={{ marginTop: 14 }}><Selo k={k(W(8, 'estudante'))}>🎓 ESTUDANTE</Selo></div>
      </Card>
      {kC > -0.2 ? <div style={{ position: 'absolute', top: 740, left: 540 - 190, width: 380, height: 380, ...entra(kC + 0.2) }}>
        <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: `conic-gradient(${LIMA} ${prog * 360}deg, #1c201b 0)`, boxShadow: `0 0 50px ${LIMA}55` }} />
        <div style={{ position: 'absolute', inset: 26, borderRadius: '50%', background: '#070907', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ fontFamily: '"Anton", Impact, sans-serif', fontSize: 150, color: LIMA, lineHeight: 1 }}>5h</div>
          <div style={{ fontFamily: MONO, fontSize: 26, color: '#9aa298' }}>pra renovar</div>
        </div>
      </div> : null}
    </>;
    manchete = ['NO MEU PLANO', ki];
  } else if (c === 9) {
    const kL = k(W(9, 'login'));
    conteudo = <>
      <Card y={480} k={ki} cor={VERM}>
        <Rotulo cor={VERM}>programa pirata</Rotulo><Titulo>Copia o teu login</Titulo>
        <div style={{ display: 'flex', alignItems: 'center', gap: 20, marginTop: 24, fontFamily: MONO, fontSize: 30 }}>
          <span style={{ padding: '10px 18px', borderRadius: 10, border: '2px solid #444', color: '#ddd' }}>🔑 voce@gmail.com</span>
          <span style={{ color: VERM, fontSize: 40, opacity: cl((kL + 0.3) / 0.2) }}>→</span>
          <span style={{ padding: '10px 18px', borderRadius: 10, border: `2px dashed ${VERM}`, color: VERM, opacity: cl((kL + 0.1) / 0.2) }}>☠ ???</span>
        </div>
      </Card>
      <Carimbo texto="ACESSO SUSPENSO" sub="QUEM BURLA PERDE" k={kL - 0.4} y={960} size={88} />
      <Anel k={kL - 0.4} y={960} r={340} cor={VERM} />
    </>;
    manchete = ['⚠ O QUE DÁ BAN', ki, VERM];
  } else if (c === 10) {
    const kO = k(W(10, 'oficial'));
    conteudo = <Card y={600} k={ki}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}><div><Rotulo>use só o oficial</Rotulo><Titulo>Antigravity</Titulo><Sub>do próprio Google, sem modificar nada</Sub></div><Selo k={kO}>✓ OFICIAL</Selo></div>
      <div style={{ marginTop: 22, fontFamily: MONO, fontSize: 30, color: '#9aa298' }}>antigravity.google</div>
    </Card>;
    manchete = ['⚠ O QUE DÁ BAN', 1, VERM];
  } else if (c === 11) {
    const kG = k(W(11, 'google'));
    conteudo = <>
      <Terminal k={ki} y={330} h={330} linhas={[{ texto: '✻ Welcome to Claude Code!', t: 0, cor: '#e8794a' }, { texto: '> instala o Antigravity pra mim', t: W(11, 'pede') - ini(11) }, { texto: '● Bash(instalador oficial)', t: W(11, 'instalar', 1) - ini(11) + 0.1, cor: LIMA }, { texto: '✓ Antigravity instalado', t: W(11, 'instalar', 1) - ini(11) + 0.6, cor: LIMA }]} />
      <BotaoGoogle k={kG + 0.9} kClique={kG} y={760} />
      {kG > 0.25 ? <div style={{ position: 'absolute', top: 900, width: '100%', textAlign: 'center' }}><Selo k={kG - 0.25}>1 VEZ SÓ</Selo></div> : null}
    </>;
    manchete = ['PRA INSTALAR', ki];
  } else if (c === 12) {
    const kG = k(W(12, 'gemini'));
    const digita = 'GEMINI'.slice(0, Math.floor(cl(kG / 0.5) * 6));
    const kL = k(W(12, 'link')), kP = k(W(12, 'passo'));
    conteudo = <>
      <Card y={330} k={ki} style={{ padding: '20px 26px' }}>
        <Rotulo>comentários</Rotulo>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginTop: 10, padding: '14px 18px', borderRadius: 14, border: `2px solid ${LIMA}` }}>
          <div style={{ flex: 1, fontFamily: SANS, fontWeight: 800, fontSize: 44, color: 'white' }}>{digita}<span style={{ opacity: Math.floor(t * 3) % 2, color: LIMA }}>|</span></div>
          <Selo k={kG - 0.6}>ENVIAR ➤</Selo>
        </div>
      </Card>
      <Card y={620} k={kL - 0.2} style={{ padding: '22px 26px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}><div style={{ width: 64, height: 64, borderRadius: 32, background: '#e8794a' }} /><div><div style={{ fontFamily: SANS, fontWeight: 800, fontSize: 34, color: 'white' }}>devputo</div><div style={{ fontFamily: MONO, fontSize: 20, color: '#888' }}>mensagem direta · agora</div></div></div>
        <div style={{ fontFamily: SANS, fontSize: 32, color: '#ddd', margin: '18px 0 8px' }}>aqui o que tu pediu:</div>
        {[['🔗', 'Link oficial do Antigravity', 'antigravity.google', kL], ['📄', 'Passo a passo', 'instalação no Claude Code', kP]].map(([ic, a, b, kk], i) => kk > 0 ? <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 18, marginTop: 14, padding: '16px 20px', borderRadius: 16, border: `2px solid ${LIMA}`, ...entra(kk) }}>
          <span style={{ fontSize: 40 }}>{ic}</span><div style={{ flex: 1 }}><div style={{ fontFamily: SANS, fontWeight: 800, fontSize: 34, color: 'white' }}>{a}</div><div style={{ fontFamily: MONO, fontSize: 22, color: '#888' }}>{b}</div></div><span style={{ width: 50, height: 50, borderRadius: 25, background: LIMA, color: '#111', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 32, fontWeight: 900 }}>✓</span>
        </div> : null)}
      </Card>
    </>;
    manchete = ['COMENTA GEMINI', ki];
  } else if (c === 14) {
    conteudo = <>
      <div style={{ position: 'absolute', top: 500, width: '100%', display: 'flex', justifyContent: 'center', ...entra(ki) }}>
        <div style={{ position: 'relative', filter: 'grayscale(.6)', opacity: 0.85 }}><IconeClaude size={280} /></div>
      </div>
      <div style={{ position: 'absolute', top: 470, left: 0, right: 0, height: 380, background: `radial-gradient(circle at 50% 50%, rgba(255,255,255,.08), transparent 45%)` }} />
      <div style={{ position: 'absolute', top: 840, width: '100%', textAlign: 'center' }}><Selo k={k(W(14, 'sozinho'))} cor={VERM}>SOZINHO?</Selo></div>
    </>;
    manchete = ['E O TEU?', ki];
  }

  const m = manchete;
  return (
    <AbsoluteFill style={{ overflow: 'hidden' }}>
      <Fundo t={t} />
      {conteudo}
      {m && t < fimVideo ? <Manchete texto={m[0]} k={m[1]} cor={m[2]} /> : null}
      {t < fimVideo ? <Legenda frase={frase} t={t} /> : null}
    </AbsoluteFill>
  );
};

// card final: segue @devputo (botão clicado)
function Final({ k }) {
  const clique = k - 0.6;
  const ok = clique > 0.1;
  return (
    <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 45%, ${LIMA}, #3c5d10 60%, #0b1205)`, alignItems: 'center', justifyContent: 'center', opacity: cl(k / 0.12) }}>
      <div style={{ position: 'absolute', inset: 0, background: `repeating-conic-gradient(from ${k * 40}deg, rgba(255,255,255,.12) 0 6deg, transparent 6deg 18deg)` }} />
      <div style={{ transform: `scale(${pop(k)})`, textAlign: 'center' }}>
        <div style={{ transform: 'scale(2.6)', margin: '0 auto 140px', width: 170 }}><Mascote quem="dev" t={k} falando={false} /></div>
        <div style={{ fontFamily: '"Anton", Impact, sans-serif', fontSize: 120, color: 'white', WebkitTextStroke: '8px #111', paintOrder: 'stroke fill' }}>@DEVPUTO</div>
        <div style={{ marginTop: 30, display: 'inline-block', padding: '22px 70px', borderRadius: 999, background: ok ? 'white' : LIMA, border: '6px solid #111', fontFamily: '"Anton", Impact, sans-serif', fontSize: 80, color: '#111', transform: `scale(${clique > 0 && clique < 0.1 ? 0.92 : 1})` }}>{ok ? 'SEGUINDO ✓' : 'SEGUIR'}</div>
      </div>
    </AbsoluteFill>
  );
}
