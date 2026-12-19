import { MAX_JOGADORES, MIN_JOGADORES, type SalaPublica } from '@burrinho/shared'
import {
  faArrowRightFromBracket,
  faCopy,
  faCrown,
  faFlagCheckered,
  faLink,
  faShareNodes,
  faSpinner,
  faUserSecret,
  faWifi,
  faXmark,
} from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { type ReactNode, useState } from 'react'
import { Botao } from '../componentes/Botao.tsx'
import { BotaoSom } from '../componentes/BotaoSom.tsx'
import { Logo } from '../componentes/Logo.tsx'
import { Rodape } from '../componentes/Rodape.tsx'
import { TemaDaSala } from '../componentes/TemaDaSala.tsx'
import { expulsarDaSala, iniciarSala, sairDaSala } from '../lib/api.ts'
import { tocar } from '../lib/sons.ts'
import { ERROS_SALA } from '../lib/textos.ts'
import type { EstadoLigacao } from '../lib/usePartida.ts'

interface Props {
  sala: SalaPublica | null
  eu: number | null
  ligacao: EstadoLigacao
  aoSair: () => void
  avisar: (texto: string) => void
  avisos: ReactNode
}

export const linkConvite = (codigo: string) => `${location.origin}/s/${codigo}`

/** Sala de espera: código e link para convidar, jogadores ligados e controlos do anfitrião. */
export function Lobby({ sala, eu, ligacao, aoSair, avisar, avisos }: Props) {
  const [aIniciar, setAIniciar] = useState(false)

  if (!sala) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-6">
        {avisos}
        <Logo tamanho="pequeno" />
        <p className="flex items-center gap-3 font-display text-breu-300 uppercase">
          <FontAwesomeIcon icon={faSpinner} spin className="text-rubi-500" />A entrar na sala…
        </p>
      </main>
    )
  }

  const souAnfitriao = eu !== null && sala.jogadores[eu]?.anfitriao === true
  const link = linkConvite(sala.codigo)
  const podeComecar = sala.jogadores.length >= MIN_JOGADORES

  const copiar = async (texto: string, rotulo: string) => {
    try {
      await navigator.clipboard.writeText(texto)
      tocar('clique')
      avisar(`${rotulo} copiado!`)
    } catch {
      avisar('Não foi possível copiar. Seleciona e copia à mão.')
    }
  }

  const partilhar = async () => {
    const texto = `Bora jogar Burrinho! Entra na minha sala com o código ${sala.codigo}:`
    if (navigator.share) {
      await navigator.share({ title: 'Burrinho Online', text: texto, url: link }).catch(() => {})
    } else {
      window.open(
        `https://wa.me/?text=${encodeURIComponent(`${texto} ${link}`)}`,
        '_blank',
        'noopener',
      )
    }
  }

  const comecar = async () => {
    setAIniciar(true)
    try {
      const r = await iniciarSala(sala.codigo)
      if (r.ok) tocar('iniciar')
      else {
        tocar('erro')
        avisar(ERROS_SALA[r.erro])
      }
    } catch {
      avisar('Não foi possível começar. Tenta outra vez.')
    } finally {
      setAIniciar(false)
    }
  }

  const expulsar = async (iniciais: string) => {
    const r = await expulsarDaSala(sala.codigo, iniciais).catch(() => null)
    if (r && !r.ok) avisar(ERROS_SALA[r.erro])
  }

  const sair = async () => {
    await sairDaSala(sala.codigo).catch(() => null)
    aoSair()
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col gap-6 p-4 sm:p-6">
      {avisos}
      <header className="flex items-center justify-between">
        <Botao variante="fantasma" tamanho="sm" icone={faArrowRightFromBracket} onClick={sair}>
          Sair da sala
        </Botao>
        <Logo tamanho="pequeno" />
        <div className="flex items-center gap-2">
          {ligacao !== 'ligado' && (
            <span className="flex items-center gap-2 rounded-full bg-rubi-900/60 px-3 py-1 font-display text-rubi-300 text-xs uppercase">
              <FontAwesomeIcon icon={faWifi} className="animate-pulse" /> A religar…
            </span>
          )}
          <BotaoSom />
        </div>
      </header>

      <h1 className="texto-brilho text-center font-display text-3xl text-tinta uppercase sm:text-4xl">
        Sala de espera
      </h1>

      <div className="mx-auto w-full max-w-md">
        <TemaDaSala regras={sala.regras} />
      </div>

      <section className="painel filete-ouro flex animate-subir flex-col items-center gap-5 p-4 sm:p-6">
        <p className="text-breu-300">Partilha o código ou o link com quem vai jogar:</p>
        <button
          type="button"
          onClick={() => copiar(sala.codigo, 'Código')}
          className="flex gap-1.5 sm:gap-2"
          aria-label={`Código da sala ${sala.codigo}. Clica para copiar.`}
          data-testid="codigo-sala"
        >
          {sala.codigo.split('').map((c, i) => (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: o código pode repetir letras
              key={i}
              className="peca size-11 animate-pop text-2xl sm:size-14 sm:text-3xl"
              style={{ animationDelay: `${i * 60}ms` }}
            >
              {c}
            </span>
          ))}
        </button>
        <div className="flex w-full max-w-xl items-center gap-2 rounded-xl border border-breu-700 bg-breu-950 py-1 pr-1 pl-4">
          <FontAwesomeIcon icon={faLink} className="text-ouro-400" />
          <input
            readOnly
            value={link}
            aria-label="Link de convite"
            className="min-w-0 flex-1 bg-transparent text-breu-100 outline-none"
            onFocus={(e) => e.target.select()}
          />
          <Botao
            tamanho="sm"
            variante="secundario"
            icone={faCopy}
            onClick={() => copiar(link, 'Link')}
          >
            Copiar
          </Botao>
        </div>
        <Botao variante="fantasma" tamanho="sm" icone={faShareNodes} onClick={partilhar}>
          Partilhar (WhatsApp…)
        </Botao>
      </section>

      <section className="painel p-4 sm:p-6">
        <h2 className="mb-4 font-display text-tinta uppercase">
          Jogadores ({sala.jogadores.length}/{MAX_JOGADORES})
        </h2>
        <ol className="flex flex-col gap-2" data-testid="jogadores-sala">
          {sala.jogadores.map((j, i) => (
            <li
              key={j.iniciais}
              className="flex animate-entrar items-center gap-3 rounded-xl bg-breu-800/70 py-2 pr-2 pl-4"
            >
              <span className="font-display text-ouro-400 text-sm">{i + 1}º</span>
              <span
                className={`size-2.5 rounded-full ${j.ligado ? 'bg-emerald-400' : 'bg-breu-500'}`}
                title={j.ligado ? 'Ligado' : 'Desligado'}
              />
              <span className="flex-1 font-display text-xl">
                {j.iniciais}
                {eu === i && <span className="ml-2 text-ouro-300 text-sm">(tu)</span>}
              </span>
              {j.anfitriao && (
                <span className="flex items-center gap-1 text-ouro-400 text-sm" title="Anfitrião">
                  <FontAwesomeIcon icon={faCrown} /> anfitrião
                </span>
              )}
              {j.convidado && (
                <span className="flex items-center gap-1 text-breu-300 text-sm" title="Sem conta">
                  <FontAwesomeIcon icon={faUserSecret} /> convidado
                </span>
              )}
              {souAnfitriao && !j.anfitriao && (
                <button
                  type="button"
                  aria-label={`Remover ${j.iniciais}`}
                  onClick={() => expulsar(j.iniciais)}
                  className="grid size-8 place-items-center rounded-md text-breu-300 hover:bg-rubi-700 hover:text-white"
                >
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              )}
            </li>
          ))}
        </ol>
        <p className="mt-4 text-breu-400 text-sm">A ordem de entrada é a ordem dos turnos.</p>
      </section>

      <div className="flex justify-center pb-6">
        {souAnfitriao ? (
          <Botao
            tamanho="lg"
            icone={faFlagCheckered}
            semSom
            onClick={comecar}
            disabled={!podeComecar || aIniciar}
            className="w-full sm:w-auto sm:min-w-72"
          >
            {aIniciar
              ? 'A começar…'
              : podeComecar
                ? 'Começar partida'
                : `Faltam ${MIN_JOGADORES - sala.jogadores.length} jogador(es)`}
          </Botao>
        ) : (
          <p className="flex items-center gap-3 font-display text-breu-300 uppercase">
            <FontAwesomeIcon icon={faSpinner} spin className="text-rubi-500" />À espera que o
            anfitrião comece…
          </p>
        )}
      </div>
      <Rodape className="mt-auto" />
    </main>
  )
}
