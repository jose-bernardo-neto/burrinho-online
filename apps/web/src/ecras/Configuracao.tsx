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
import { Rodape } from '../componentes/Rodape.tsx'
import { criarPartida, criarSala, obterTemas } from '../lib/api.ts'
import type { Sessao } from '../lib/armazenamento.ts'
import { tocar } from '../lib/sons.ts'
import { ERROS_CONFIGURACAO, ERROS_SALA } from '../lib/textos.ts'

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
  /** local: pass-and-play com a lista de jogadores; online: cria uma sala. */
  modo?: 'local' | 'online'
  configInicial: ConfigPartida | null
  aoVoltar: () => void
  aoCriada: (sessao: Sessao, config: ConfigPartida) => void
  aoCriadaSala?: (codigo: string, config: ConfigPartida) => void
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
    <section className="painel filete-ouro flex min-w-0 flex-col gap-4 p-4 sm:p-6">
      <h2 className="flex items-center gap-3 font-display text-lg text-tinta uppercase">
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
                ? 'bg-rubi-500 text-sobre-primaria shadow-[0_3px_0_var(--color-rubi-900)]'
                : 'bg-breu-800 text-breu-300 hover:text-tinta'
            }`}
          >
            {o.rotulo}
          </button>
        )
      })}
    </div>
  )
}

export function Configuracao({
  modo = 'local',
  configInicial,
  aoVoltar,
  aoCriada,
  aoCriadaSala,
}: Props) {
  const online = modo === 'online'
  const [temas, setTemas] = useState<TemaResumo[] | null>(null)
  const [config, setConfig] = useState<ConfigPartida>(configInicial ?? CONFIG_INICIAL)
  const [novoJogador, setNovoJogador] = useState('')
  const [minhasIniciais, setMinhasIniciais] = useState(configInicial?.jogadores[0] ?? '')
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
      if (online) {
        const r = await criarSala({
          tema: config.tema,
          exigirAcentos: config.exigirAcentos,
          tempoJogadaSeg: config.tempoJogadaSeg,
          tempoInterrogacaoSeg: config.tempoInterrogacaoSeg,
          iniciais: minhasIniciais,
        })
        if (r.ok) {
          tocar('iniciar')
          aoCriadaSala?.(r.sala.codigo, { ...config, jogadores: [minhasIniciais] })
        } else {
          tocar('erro')
          const detalhes = r.detalhes?.map((e) => ERROS_CONFIGURACAO[e]) ?? []
          setErros(detalhes.length > 0 ? detalhes : [ERROS_SALA[r.erro]])
        }
        return
      }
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
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col gap-6 p-4 sm:p-6">
      <header className="flex items-center justify-between">
        <Botao variante="fantasma" tamanho="sm" icone={faArrowLeft} onClick={aoVoltar}>
          Voltar
        </Botao>
        <Logo tamanho="pequeno" />
        <BotaoSom />
      </header>

      <h1 className="texto-brilho text-center font-display text-3xl text-tinta uppercase sm:text-4xl">
        {online ? 'Nova sala online' : 'Nova partida'}
      </h1>

      <div className="grid animate-subir grid-cols-[minmax(0,1fr)] gap-4 sm:gap-6 md:grid-cols-2">
        <Seccao icone={faLayerGroup} titulo="Tema">
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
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
                  className={`flex min-w-0 flex-col items-center gap-2 rounded-xl border-2 p-3 font-display text-sm uppercase transition-all sm:gap-3 sm:p-4 sm:text-base ${
                    ativo
                      ? 'border-rubi-500 bg-rubi-900/40 text-tinta shadow-[0_0_24px_color-mix(in_srgb,var(--color-rubi-500)_35%,transparent)]'
                      : 'border-breu-700 bg-breu-800/60 text-breu-300 hover:border-breu-500 hover:text-tinta'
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

        {online ? (
          <Seccao icone={faUsers} titulo="As tuas iniciais">
            <input
              value={minhasIniciais}
              onChange={(e) =>
                setMinhasIniciais(e.target.value.replace(/[^a-zA-Z]/g, '').toUpperCase())
              }
              maxLength={3}
              placeholder="Iniciais (ex.: JN)"
              aria-label="As tuas iniciais"
              className="h-12 rounded-xl border border-breu-600 bg-breu-950 px-4 font-display text-xl tracking-widest uppercase placeholder:font-corpo placeholder:text-base placeholder:tracking-normal placeholder:normal-case focus:border-rubi-500 focus:outline-none"
            />
            <p className="text-breu-400 text-sm">
              Depois de criares a sala, partilha o link ou o código. Os outros entram com as
              iniciais deles, com ou sem conta.
            </p>
          </Seccao>
        ) : (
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
              <Botao
                type="submit"
                icone={faPlus}
                semSom
                disabled={jogadores.length >= MAX_JOGADORES}
              >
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
                    className="grid size-8 place-items-center rounded-md text-breu-300 hover:bg-breu-700 hover:text-tinta disabled:opacity-25"
                  >
                    <FontAwesomeIcon icon={faArrowUp} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Descer ${j}`}
                    disabled={i === jogadores.length - 1}
                    onClick={() => mover(i, 1)}
                    className="grid size-8 place-items-center rounded-md text-breu-300 hover:bg-breu-700 hover:text-tinta disabled:opacity-25"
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
        )}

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

      {/* No telemóvel o botão fica preso ao fundo do ecrã, sempre à mão. */}
      <div className="vidro sticky bottom-3 z-30 -mx-1 flex justify-center rounded-2xl p-2 sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0 sm:pb-6 sm:backdrop-blur-none">
        <Botao
          tamanho="lg"
          icone={faFlagCheckered}
          semSom
          onClick={comecar}
          disabled={
            aEnviar ||
            temas === null ||
            (online ? minhasIniciais.length < 2 : jogadores.length < MIN_JOGADORES)
          }
          className="w-full sm:w-auto sm:min-w-72"
        >
          {aEnviar ? 'A preparar…' : online ? 'Criar sala' : 'Começar'}
        </Botao>
      </div>
      <Rodape className="mt-auto" />
    </main>
  )
}
