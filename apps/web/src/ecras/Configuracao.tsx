import {
  type Configuracao as ConfigPartida,
  MAX_JOGADORES,
  MIN_JOGADORES,
  normalizarIniciais,
  type TemaResumo,
} from '@burrinho/shared'
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import {
  faAppleWhole,
  faArrowDown,
  faArrowLeft,
  faArrowUp,
  faEarthEurope,
  faFlagCheckered,
  faGear,
  faLayerGroup,
  faPaw,
  faPlus,
  faUsers,
  faXmark,
} from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { type FormEvent, type ReactNode, useEffect, useState } from 'react'
import { Botao } from '../componentes/Botao.tsx'
import { BotaoSom } from '../componentes/BotaoSom.tsx'
import { Logo } from '../componentes/Logo.tsx'
import { criarPartida, obterTemas } from '../lib/api.ts'
import type { Sessao } from '../lib/armazenamento.ts'
import { tocar } from '../lib/sons.ts'
import { ERROS_CONFIGURACAO } from '../lib/textos.ts'

const ICONES_TEMA: Record<string, IconDefinition> = {
  paises: faEarthEurope,
  animais: faPaw,
  frutas: faAppleWhole,
}

const TEMPOS_JOGADA = [10, 15, 30, 60]
const TEMPOS_INTERROGACAO = [15, 30, 60]

const CONFIG_INICIAL: ConfigPartida = {
  tema: 'paises',
  jogadores: [],
  exigirAcentos: false,
  tempoJogadaSeg: 15,
  tempoInterrogacaoSeg: 30,
}

interface Props {
  configInicial: ConfigPartida | null
  aoVoltar: () => void
  aoCriada: (sessao: Sessao, config: ConfigPartida) => void
}

function Seccao({
  icone,
  titulo,
  children,
}: {
  icone: IconDefinition
  titulo: string
  children: ReactNode
}) {
  return (
    <section className="painel filete-ouro flex flex-col gap-4 p-6">
      <h2 className="flex items-center gap-3 font-display text-lg text-white uppercase">
        <FontAwesomeIcon icon={icone} className="text-rubi-500" />
        {titulo}
      </h2>
      {children}
    </section>
  )
}

function Opcoes<T extends string | number | boolean>({
  valor,
  opcoes,
  aoMudar,
}: {
  valor: T
  opcoes: { valor: T; rotulo: string }[]
  aoMudar: (v: T) => void
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {opcoes.map((o) => {
        const ativo = o.valor === valor
        return (
          <button
            key={String(o.valor)}
            type="button"
            aria-pressed={ativo}
            onClick={() => {
              tocar('clique')
              aoMudar(o.valor)
            }}
            className={`h-10 rounded-lg px-4 font-display text-sm uppercase transition-colors ${
              ativo
                ? 'bg-rubi-500 text-white shadow-[0_3px_0_var(--color-rubi-900)]'
                : 'bg-breu-800 text-breu-300 hover:text-white'
            }`}
          >
            {o.rotulo}
          </button>
        )
      })}
    </div>
  )
}

export function Configuracao({ configInicial, aoVoltar, aoCriada }: Props) {
  const [temas, setTemas] = useState<TemaResumo[] | null>(null)
  const [config, setConfig] = useState<ConfigPartida>(configInicial ?? CONFIG_INICIAL)
  const [novoJogador, setNovoJogador] = useState('')
  const [erros, setErros] = useState<string[]>([])
  const [aEnviar, setAEnviar] = useState(false)

  useEffect(() => {
    obterTemas()
      .then(setTemas)
      .catch(() => setErros(['Não foi possível carregar os temas. O servidor está ligado?']))
  }, [])

  const mudar = (parcial: Partial<ConfigPartida>) => setConfig((c) => ({ ...c, ...parcial }))
  const jogadores = config.jogadores

  const adicionar = (e: FormEvent) => {
    e.preventDefault()
    const iniciais = normalizarIniciais(novoJogador)
    if (!/^[A-Z]{2,3}$/.test(iniciais)) return setErros([ERROS_CONFIGURACAO.INICIAIS_INVALIDAS])
    if (jogadores.includes(iniciais)) return setErros([ERROS_CONFIGURACAO.INICIAIS_REPETIDAS])
    if (jogadores.length >= MAX_JOGADORES)
      return setErros([ERROS_CONFIGURACAO.JOGADORES_EXCESSIVOS])
    tocar('letra')
    setErros([])
    mudar({ jogadores: [...jogadores, iniciais] })
    setNovoJogador('')
  }

  const mover = (i: number, delta: number) => {
    const lista = [...jogadores]
    const [j] = lista.splice(i, 1)
    if (j === undefined) return
    lista.splice(i + delta, 0, j)
    tocar('clique')
    mudar({ jogadores: lista })
  }

  const comecar = async () => {
    setAEnviar(true)
    setErros([])
    try {
      const r = await criarPartida(config)
      if (r.ok) {
        tocar('iniciar')
        aoCriada({ partidaId: r.partidaId, token: r.token }, config)
      } else {
        tocar('erro')
        setErros(r.erros.map((e) => ERROS_CONFIGURACAO[e]))
      }
    } catch {
      tocar('erro')
      setErros(['Não foi possível criar a partida. Tenta outra vez.'])
    } finally {
      setAEnviar(false)
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col gap-6 p-6">
      <header className="flex items-center justify-between">
        <Botao variante="fantasma" tamanho="sm" icone={faArrowLeft} onClick={aoVoltar}>
          Voltar
        </Botao>
        <Logo tamanho="pequeno" />
        <BotaoSom />
      </header>

      <h1 className="texto-brilho text-center font-display text-4xl text-white uppercase">
        Nova partida
      </h1>

      <div className="grid animate-subir gap-6 md:grid-cols-2">
        <Seccao icone={faLayerGroup} titulo="Tema">
          <div className="grid grid-cols-3 gap-3">
            {(temas ?? []).map((t) => {
              const ativo = config.tema === t.slug
              return (
                <button
                  key={t.slug}
                  type="button"
                  aria-pressed={ativo}
                  onClick={() => {
                    tocar('clique')
                    mudar({ tema: t.slug })
                  }}
                  className={`flex flex-col items-center gap-3 rounded-xl border-2 p-4 font-display uppercase transition-all ${
                    ativo
                      ? 'border-rubi-500 bg-rubi-900/40 text-white shadow-[0_0_24px_rgb(229_25_43/0.35)]'
                      : 'border-breu-700 bg-breu-800/60 text-breu-300 hover:border-breu-500 hover:text-white'
                  }`}
                >
                  <FontAwesomeIcon
                    icon={ICONES_TEMA[t.slug] ?? faLayerGroup}
                    className={`text-3xl ${ativo ? 'text-ouro-400' : ''}`}
                  />
                  {t.nome}
                </button>
              )
            })}
            {temas === null && <p className="col-span-3 text-breu-400">A carregar temas…</p>}
          </div>
        </Seccao>

        <Seccao icone={faUsers} titulo={`Jogadores (${jogadores.length}/${MAX_JOGADORES})`}>
          <form onSubmit={adicionar} className="flex gap-2">
            <input
              value={novoJogador}
              onChange={(e) =>
                setNovoJogador(e.target.value.replace(/[^a-zA-Z]/g, '').toUpperCase())
              }
              maxLength={3}
              placeholder="Iniciais (ex.: JN)"
              aria-label="Iniciais do jogador"
              className="h-12 min-w-0 flex-1 rounded-xl border border-breu-600 bg-breu-950 px-4 font-display text-xl tracking-widest uppercase placeholder:font-corpo placeholder:text-base placeholder:tracking-normal placeholder:normal-case focus:border-rubi-500 focus:outline-none"
            />
            <Botao type="submit" icone={faPlus} semSom disabled={jogadores.length >= MAX_JOGADORES}>
              Juntar
            </Botao>
          </form>
          <ol className="flex flex-col gap-2">
            {jogadores.map((j, i) => (
              <li
                key={j}
                className="flex animate-entrar items-center gap-3 rounded-xl bg-breu-800/70 py-2 pr-2 pl-4"
              >
                <span className="font-display text-ouro-400 text-sm">{i + 1}º</span>
                <span className="flex-1 font-display text-xl">{j}</span>
                <button
                  type="button"
                  aria-label={`Subir ${j}`}
                  disabled={i === 0}
                  onClick={() => mover(i, -1)}
                  className="grid size-8 place-items-center rounded-md text-breu-300 hover:bg-breu-700 hover:text-white disabled:opacity-25"
                >
                  <FontAwesomeIcon icon={faArrowUp} />
                </button>
                <button
                  type="button"
                  aria-label={`Descer ${j}`}
                  disabled={i === jogadores.length - 1}
                  onClick={() => mover(i, 1)}
                  className="grid size-8 place-items-center rounded-md text-breu-300 hover:bg-breu-700 hover:text-white disabled:opacity-25"
                >
                  <FontAwesomeIcon icon={faArrowDown} />
                </button>
                <button
                  type="button"
                  aria-label={`Remover ${j}`}
                  onClick={() => {
                    tocar('clique')
                    mudar({ jogadores: jogadores.filter((x) => x !== j) })
                  }}
                  className="grid size-8 place-items-center rounded-md text-breu-300 hover:bg-rubi-700 hover:text-white"
                >
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </li>
            ))}
            {jogadores.length === 0 && (
              <li className="text-breu-400">
                Junta pelo menos {MIN_JOGADORES} jogadores. A ordem conta!
              </li>
            )}
          </ol>
        </Seccao>

        <Seccao icone={faGear} titulo="Regras">
          <div className="flex flex-col gap-2">
            <span className="text-breu-300 text-sm">Acentuação</span>
            <Opcoes
              valor={config.exigirAcentos}
              aoMudar={(v) => mudar({ exigirAcentos: v })}
              opcoes={[
                { valor: false, rotulo: 'Ignorar' },
                { valor: true, rotulo: 'Exigir' },
              ]}
            />
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-breu-300 text-sm">Tempo por jogada</span>
            <Opcoes
              valor={config.tempoJogadaSeg}
              aoMudar={(v) => mudar({ tempoJogadaSeg: v })}
              opcoes={TEMPOS_JOGADA.map((s) => ({ valor: s, rotulo: `${s}s` }))}
            />
          </div>
        </Seccao>

        <Seccao icone={faFlagCheckered} titulo="Interrogação">
          <div className="flex flex-col gap-2">
            <span className="text-breu-300 text-sm">Tempo para responder</span>
            <Opcoes<number | 0>
              valor={config.tempoInterrogacaoSeg ?? 0}
              aoMudar={(v) => mudar({ tempoInterrogacaoSeg: v === 0 ? null : v })}
              opcoes={[
                ...TEMPOS_INTERROGACAO.map((s) => ({ valor: s, rotulo: `${s}s` })),
                { valor: 0, rotulo: 'Sem limite' },
              ]}
            />
          </div>
          <p className="text-breu-400 text-sm">
            Quem é interrogado tem de escrever a palavra completa que tinha em mente.
          </p>
        </Seccao>
      </div>

      {erros.length > 0 && (
        <ul className="animate-tremer rounded-xl border border-rubi-500/60 bg-rubi-900/30 px-5 py-3 text-rubi-300">
          {erros.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}

      <div className="flex justify-center pb-6">
        <Botao
          tamanho="lg"
          icone={faFlagCheckered}
          semSom
          onClick={comecar}
          disabled={aEnviar || jogadores.length < MIN_JOGADORES || temas === null}
          className="min-w-72"
        >
          {aEnviar ? 'A preparar…' : 'Começar'}
        </Botao>
      </div>
    </main>
  )
}
