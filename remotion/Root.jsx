import React from 'react';
import { Composition, Still, staticFile } from 'remotion';
import { Diario, calcularLinhaDoTempo } from './Diario.jsx';
import { Capa } from './Capa.jsx';
import { Teste3D, DURACAO_3D, calcularTempos } from './tres/Teste3D.jsx';
import { Esquete3D } from './tres/Esquete3D.jsx';

const FPS = 30;

// Lê public/render/<id>/video.json (gerado pelo "npm run video") e calcula a duração.
const calcularMetadados = async ({ props }) => {
  const resp = await fetch(staticFile(`render/${props.id}/video.json`));
  if (!resp.ok) throw new Error(`Rode antes: npm run video -- ${props.id} --sem-render`);
  const video = await resp.json();
  const { total } = calcularLinhaDoTempo(video.falas, FPS);
  return { durationInFrames: Math.max(total, 1), props: { ...props, video } };
};

// Esquete 3D: lê public/render/<id>/esquete.json (gerado pelo estudio/esquete-video.mjs).
const carregarEsquete = async ({ props }) => {
  const resp = await fetch(staticFile(`render/${props.id}/esquete.json`));
  if (!resp.ok) throw new Error(`Rode antes: node estudio/esquete-video.mjs ${props.id} --sem-render`);
  const esquete = await resp.json();
  return { durationInFrames: Math.max(30, Math.ceil(esquete.total * FPS)), props: { ...props, esquete } };
};

// Vídeo da ponte: se existir public/render/ponte/dub.json (dublar-ponte.bat), usa a dublagem.
const carregarPonte = async ({ props }) => {
  const resp = await fetch(staticFile('render/ponte/dub.json')).catch(() => null);
  if (!resp?.ok) return { durationInFrames: Math.round(DURACAO_3D * FPS), props: { ...props, dub: null } };
  const dub = await resp.json();
  return { durationInFrames: Math.ceil(calcularTempos(dub).total * FPS), props: { ...props, dub } };
};

// Capa: lê public/render/<id>/capa.json (gerado pelo estudio/capa.mjs).
const carregarCapa = async ({ props }) => {
  const resp = await fetch(staticFile(`render/${props.id}/capa.json`));
  if (!resp.ok) throw new Error(`Rode antes: node estudio/capa.mjs ${props.id}`);
  return { props: { ...props, capa: await resp.json() } };
};

export const Root = () => (
  <>
  {/* protótipo do formato 3D (devputo low-poly + IAs) */}
  <Composition id="Esquete3D" component={Esquete3D} width={1080} height={1920} fps={FPS} durationInFrames={900} defaultProps={{ id: 'exemplo-esquete', esquete: null }} calculateMetadata={carregarEsquete} />
  <Composition id="Teste3D" component={Teste3D} width={1080} height={1920} fps={FPS} durationInFrames={Math.round(DURACAO_3D * FPS)} defaultProps={{ dub: null }} calculateMetadata={carregarPonte} />
  <Still id="Capa" component={Capa} width={1080} height={1920} defaultProps={{ id: 'catarata', capa: null }} calculateMetadata={carregarCapa} />
  <Composition
    id="Diario"
    component={Diario}
    width={1080}
    height={1920}
    fps={FPS}
    durationInFrames={300}
    defaultProps={{ id: 'catarata', video: null }}
    calculateMetadata={calcularMetadados}
  />
  </>
);
