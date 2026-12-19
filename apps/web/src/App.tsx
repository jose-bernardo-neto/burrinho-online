import type { Configuracao as ConfigPartida } from '@burrinho/shared'
import { useCallback, useMemo, useState } from 'react'
import { Configuracao } from './ecras/Configuracao.tsx'
import { Entrar } from './ecras/Entrar.tsx'
import { EntrarSala } from './ecras/EntrarSala.tsx'
import { Inicio } from './ecras/Inicio.tsx'
import { Jogo } from './ecras/Jogo.tsx'
import { MinhasSalas } from './ecras/MinhasSalas.tsx'
import { Redefinir } from './ecras/Redefinir.tsx'
import {
  gravarSala,
  gravarSessao,
  gravarUltimaConfig,
  type LigacaoJogo,
  lerSala,
  lerSessao,
  lerUltimaConfig,
  type Sessao,
} from './lib/armazenamento.ts'
import { authCliente, type UtilizadorSessao, useSessao } from './lib/auth.ts'

type Ecra =
  | { nome: 'inicio' }
  | { nome: 'config' }
  | { nome: 'config-online' }
  | { nome: 'entrar'; motivo?: string; depois: Ecra }
  | { nome: 'entrar-sala'; codigo?: string }
  | { nome: 'redefinir'; token: string | null }
  | { nome: 'salas' }
  | { nome: 'jogo'; alvo: LigacaoJogo }

const RE_LINK_SALA = /^\/s\/([A-Za-z0-9-]{4,16})\/?$/

/** Ecrã inicial a partir do URL (link de convite, recuperação) ou de uma partida guardada. */
function ecraInicial(): Ecra {
  const link = RE_LINK_SALA.exec(location.pathname)
  if (link?.[1]) return { nome: 'entrar-sala', codigo: link[1] }
  if (location.pathname === '/redefinir') {
    return { nome: 'redefinir', token: new URLSearchParams(location.search).get('token') }
  }
  const sessao = lerSessao()
  if (sessao) return { nome: 'jogo', alvo: { modo: 'local', ...sessao } }
  return { nome: 'inicio' }
}

const irPara = (caminho: string) => {
  if (location.pathname !== caminho) history.replaceState(null, '', caminho)
}

export function App() {
  const [ecra, setEcraBruto] = useState<Ecra>(ecraInicial)
  const [sessaoGuardada, setSessaoGuardada] = useState(lerSessao)
  const [salaGuardada, setSalaGuardada] = useState(lerSala)
  const { data: sessaoAuth, refetch } = useSessao()
  const utilizador = (sessaoAuth?.user ?? null) as UtilizadorSessao | null
  const temConta = utilizador !== null && !utilizador.isAnonymous

  /** Muda de ecrã e mantém o URL coerente (/s/CODIGO enquanto se está numa sala). */
  const setEcra = useCallback((novo: Ecra) => {
    if (novo.nome === 'jogo' && novo.alvo.modo === 'sala') irPara(`/s/${novo.alvo.codigo}`)
    else if (novo.nome !== 'entrar-sala' && novo.nome !== 'redefinir') irPara('/')
    setEcraBruto(novo)
  }, [])

  const entrarNoJogo = useCallback(
    (sessao: Sessao, config: ConfigPartida) => {
      gravarSessao(sessao)
      gravarUltimaConfig(config)
      setSessaoGuardada(sessao)
      setEcra({ nome: 'jogo', alvo: { modo: 'local', ...sessao } })
    },
    [setEcra],
  )

  const entrarNaSala = useCallback(
    (codigo: string) => {
      gravarSala(codigo)
      setSalaGuardada(codigo)
      setEcra({ nome: 'jogo', alvo: { modo: 'sala', codigo } })
    },
    [setEcra],
  )

  const esquecer = useCallback((alvo: LigacaoJogo) => {
    if (alvo.modo === 'local') {
      gravarSessao(null)
      setSessaoGuardada(null)
    } else {
      gravarSala(null)
      setSalaGuardada(null)
    }
  }, [])

  /** Pede login antes de criar uma sala (convidados anónimos também têm de criar conta). */
  const criarSala = () => {
    if (temConta) setEcra({ nome: 'config-online' })
    else
      setEcra({
        nome: 'entrar',
        motivo: 'Para criar uma sala precisas de uma conta. Os convidados não precisam.',
        depois: { nome: 'config-online' },
      })
  }

  // O alvo do jogo tem de ser estável entre renderizações (o hook liga-se por ele).
  const alvo = ecra.nome === 'jogo' ? ecra.alvo : null
  // biome-ignore lint/correctness/useExhaustiveDependencies: depende só da identidade do alvo
  const alvoEstavel = useMemo(() => alvo, [alvo && JSON.stringify(alvo)])

  switch (ecra.nome) {
    case 'inicio':
      return (
        <Inicio
          utilizador={utilizador}
          podeContinuar={sessaoGuardada !== null}
          salaGuardada={salaGuardada}
          aoNovaPartida={() => setEcra({ nome: 'config' })}
          aoContinuar={() =>
            sessaoGuardada && setEcra({ nome: 'jogo', alvo: { modo: 'local', ...sessaoGuardada } })
          }
          aoCriarSala={criarSala}
          aoEntrarComCodigo={() => setEcra({ nome: 'entrar-sala' })}
          aoVoltarASala={() => salaGuardada && entrarNaSala(salaGuardada)}
          aoEntrarConta={() => setEcra({ nome: 'entrar', depois: { nome: 'inicio' } })}
          aoVerSalas={() => setEcra({ nome: 'salas' })}
          aoSairConta={async () => {
            await authCliente.signOut()
            gravarSala(null)
            setSalaGuardada(null)
            refetch()
          }}
        />
      )
    case 'entrar':
      return (
        <Entrar
          motivo={ecra.motivo}
          aoVoltar={() => setEcra({ nome: 'inicio' })}
          aoEntrar={() => {
            refetch()
            setEcra(ecra.depois)
          }}
        />
      )
    case 'config':
    case 'config-online':
      return (
        <Configuracao
          key={ecra.nome}
          modo={ecra.nome === 'config' ? 'local' : 'online'}
          configInicial={lerUltimaConfig()}
          aoVoltar={() => setEcra({ nome: 'inicio' })}
          aoCriada={entrarNoJogo}
          aoCriadaSala={(codigo, config) => {
            gravarUltimaConfig(config)
            entrarNaSala(codigo)
          }}
        />
      )
    case 'entrar-sala':
      return (
        <EntrarSala
          codigoInicial={ecra.codigo}
          aoVoltar={() => setEcra({ nome: 'inicio' })}
          aoEntrou={entrarNaSala}
        />
      )
    case 'salas':
      return (
        <MinhasSalas
          aoVoltar={() => setEcra({ nome: 'inicio' })}
          aoEntrar={entrarNaSala}
          aoCriarSala={criarSala}
          aoEncerrada={(codigo) => {
            if (salaGuardada === codigo) {
              gravarSala(null)
              setSalaGuardada(null)
            }
          }}
        />
      )
    case 'redefinir':
      return <Redefinir token={ecra.token} aoTerminar={() => setEcra({ nome: 'inicio' })} />
    case 'jogo': {
      const alvoJogo = alvoEstavel ?? ecra.alvo
      const sair = () => {
        esquecer(alvoJogo)
        setEcra({ nome: 'inicio' })
      }
      return (
        <Jogo
          key={alvoJogo.modo === 'local' ? alvoJogo.partidaId : alvoJogo.codigo}
          alvo={alvoJogo}
          aoSair={sair}
          aoNovaPartida={() => {
            esquecer(alvoJogo)
            if (alvoJogo.modo === 'sala') criarSala()
            else setEcra({ nome: 'config' })
          }}
          aoRevanche={entrarNoJogo}
          aoPartidaPerdida={sair}
        />
      )
    }
  }
}
