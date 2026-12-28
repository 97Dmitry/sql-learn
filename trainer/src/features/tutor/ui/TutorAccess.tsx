import {RefreshCw} from 'lucide-react'
import {useProgress} from '../../../entities/profile'
import {useNavigation} from '../../../shared/navigation'
import {cx} from '../../../shared/ui'
import {choice} from '../model/reviews'
import {useReviews, useTutor} from './context'

export function TutorAccess() {
  const {panel} = useNavigation()
  const reviews = useTutor()
  const {status, models, loading, busy} = useReviews()
  const selected = choice(useProgress().profile.settings, models)
  return <div className="access">
    <span className={cx('dot', status === 'ready' ? 'ok' : 'waiting')}/>
    <span>{!status ? (loading ? 'Проверяем доступ…' : 'Проверка через Codex') : status === 'ready' ? selected.label :
      status === 'login' ? 'Войди в Codex для проверки решений.' :
      status === 'missing' ? 'Для проверки нужен Codex CLI.' : 'Нет связи с Codex CLI.'}
    </span>
    <button className="link" onClick={() => panel('codex')}>{status === 'login' ? 'Войти' : 'Настроить'}</button>
    <button className="link" disabled={loading || !!busy} aria-label="Обновить доступ к Codex" onClick={() => reviews.refresh()}><RefreshCw size={13}/></button>
  </div>
}
