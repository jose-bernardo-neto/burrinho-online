import type { Configuracao as ConfigPartida } from '@burrinho/shared'
import { useCallback, useState } from 'react'
import { Configuracao } from './ecras/Configuracao.tsx'
import { Inicio } from './ecras/Inicio.tsx'
import { Jogo } from './ecras/Jogo.tsx'
import {
  gravarSessao,
  gravarUltimaConfig,
  lerSessao,
  lerUltimaConfig,
  type Sessao,
} from './lib/armazenamento.ts'

type Ecra = { nome: 'inicio' } | { nome: 'config' } | { nome: 'jogo'; sessao: Sessao }

export function App() {
  // Se houver uma partida guardada, retoma-a logo (ex.: depois de recarregar a página).
  const [ecra, setEcra] = useState<Ecra>(() => {
    const sessao = lerSessao()
    return sessao ? { nome: 'jogo', sessao } : { nome: 'inicio' }
  })
  const [sessaoGuardada, setSessaoGuardada] = useState(lerSessao)

  const entrarNoJogo = useCallback((sessao: Sessao, config: ConfigPartida) => {
    gravarSessao(sessao)
    gravarUltimaConfig(config)
    setSessaoGuardada(sessao)
    setEcra({ nome: 'jogo', sessao })
  }, [])

  const esquecerPartida = useCallback(() => {
    gravarSessao(null)
    setSessaoGuardada(null)
  }, [])

  switch (ecra.nome) {
    case 'inicio':
      return (
        <Inicio
          podeContinuar={sessaoGuardada !== null}
          aoNovaPartida={() => setEcra({ nome: 'config' })}
          aoContinuar={() => sessaoGuardada && setEcra({ nome: 'jogo', sessao: sessaoGuardada })}
        />
      )
    case 'config':
      return (
        <Configuracao
          configInicial={lerUltimaConfig()}
          aoVoltar={() => setEcra({ nome: 'inicio' })}
          aoCriada={entrarNoJogo}
        />
      )
    case 'jogo':
      return (
        <Jogo
          key={ecra.sessao.partidaId}
          sessao={ecra.sessao}
          aoSair={() => {
            esquecerPartida()
            setEcra({ nome: 'inicio' })
          }}
          aoNovaPartida={() => {
            esquecerPartida()
            setEcra({ nome: 'config' })
          }}
          aoRevanche={entrarNoJogo}
          aoPartidaPerdida={() => {
            esquecerPartida()
            setEcra({ nome: 'inicio' })
          }}
        />
      )
  }
}
