import {
  faCircleQuestion,
  faHourglassEnd,
  faLock,
  faMagnifyingGlass,
  faPuzzlePiece,
  faSkull,
} from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { Botao } from '../componentes/Botao.tsx'
import { Modal } from '../componentes/Modal.tsx'

const REGRAS = [
  {
    icone: faPuzzlePiece,
    titulo: 'Uma letra por vez',
    texto: 'Na tua vez, acrescenta uma letra ao fim da palavra, dentro do tema escolhido.',
  },
  {
    icone: faLock,
    titulo: 'Fechar palavra',
    texto:
      'Se a tua letra completa uma palavra válida, carrega em Fechar. Se estiver certa, começas a próxima; se não, levas uma letra.',
  },
  {
    icone: faMagnifyingGlass,
    titulo: 'Interrogar',
    texto:
      'Achas que está a mentir? Interroga quem jogou a última letra: tem de escrever a palavra que tinha em mente. Quem perder leva uma letra, e quem interrogou começa a próxima.',
  },
  {
    icone: faHourglassEnd,
    titulo: 'Cronómetro',
    texto: 'Se o tempo acabar na tua vez, levas uma letra.',
  },
  {
    icone: faSkull,
    titulo: 'BURRINHO',
    texto:
      'Cada erro dá uma letra de B-U-R-R-I-N-H-O. Quem completar a palavra está fora. O último que resta ganha.',
  },
]

export function ComoJogar({ aoFechar }: { aoFechar: () => void }) {
  return (
    <Modal rotulo="Como jogar" largura="max-w-2xl">
      <h2 className="mb-6 flex items-center gap-3 font-display text-3xl text-white uppercase">
        <FontAwesomeIcon icon={faCircleQuestion} className="text-rubi-500" />
        Como jogar
      </h2>
      <ul className="flex flex-col gap-4">
        {REGRAS.map((r) => (
          <li key={r.titulo} className="flex gap-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-rubi-900/60 text-rubi-400">
              <FontAwesomeIcon icon={r.icone} />
            </span>
            <div>
              <h3 className="font-display text-ouro-300 uppercase">{r.titulo}</h3>
              <p className="text-breu-300">{r.texto}</p>
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-8 flex justify-end">
        <Botao onClick={aoFechar}>Bora jogar</Botao>
      </div>
    </Modal>
  )
}
