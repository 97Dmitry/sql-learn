import {useEffect} from 'react'
import {ExternalLink, LoaderCircle, LogIn, LogOut, RefreshCw} from 'lucide-react'
import {useProgress, useStore} from '../../../entities/profile'
import {choice, useReviews, useTutor} from '../../../features/tutor'
import {CopyButton, cx, IconButton, useFeedback} from '../../../shared/ui'

export function CodexSettings() {
  const store = useStore()
  const reviews = useTutor()
  const {confirm} = useFeedback()
  const {settings} = useProgress().profile
  const {models = [], login, transient, status, busy, loading, authError} = useReviews()
  const {model, levels, valid, effort} = choice(settings, models)
  const idle = !loading && !busy
  const ready = status === 'ready'
  useEffect(() => {if (!reviews.state().busy) void reviews.refresh()}, [reviews])
  useEffect(() => {
    if (!login) return
    const timer = window.setInterval(() => void reviews.refresh(), 3000)
    return () => window.clearInterval(timer)
  }, [reviews, login])
  const labels = {
    ready: 'Аккаунт ChatGPT подключён', login: 'Требуется вход в ChatGPT',
    missing: 'Codex CLI не найден', unavailable: 'Codex не отвечает',
  }
  const set = (model: string, effort: string) => store.change({settings: {...settings, model, effort}})
  return <div className="settings-body scroll codex-settings">
    <div className="status-card">
      <span className={cx('dot', ready ? 'ok' : 'waiting')}/>
      <div><b>{status ? labels[status] : 'Подключение к Codex…'}</b>
        <p className="sub">{busy ? `Идёт проверка ${busy}` : transient ? 'Сеанс действует, пока работает процесс Codex.' : 'Отдельный профиль SQL Learn'}</p>
      </div>
      <IconButton className={cx('push', !!loading && 'spin')} icon={RefreshCw} label="Обновить список моделей" disabled={!idle} onClick={() => reviews.refresh()}/>
    </div>
    {authError && <p role="alert" className="danger-text">{authError}</p>}
    {status === 'missing' && <p>Установи <a href="https://developers.openai.com/codex/cli/" target="_blank" rel="noreferrer">Codex CLI</a>, затем перезапусти SQL Learn. Можно указать путь параметром <code>-codex</code>.</p>}
    {status === 'unavailable' && !authError && <p>Проверь версию Codex CLI и доступ к сети. Попробуй обновить список моделей.</p>}
    {login ? <div className="device-code">
      <p>Открой страницу входа, войди в ChatGPT и введи код. Если вход по коду устройства отключён, включи его в настройках безопасности ChatGPT.</p>
      <div className="inline"><code>{login.userCode}</code><CopyButton text={login.userCode} label="Копировать код входа"/></div>
      <p className="sub">Не передавай этот код другим. После подтверждения окно обновится автоматически.</p>
      <div className="inline wrap">
        <a href={login.verificationUrl} className="btn primary" target="_blank" rel="noreferrer">Перейти к входу<ExternalLink size={15}/></a>
        <button className="btn outline" disabled={!idle} onClick={() => reviews.refresh('cancel')}>Отменить вход</button>
      </div>
    </div> : status === 'login' ? <button className="btn primary" disabled={!idle} onClick={() => reviews.refresh('login')}>
      {loading ? <LoaderCircle className="spin" size={16}/> : <LogIn size={16}/>}Войти по коду устройства
    </button> : ready && <button className="link" disabled={!idle} onClick={async () => {
      if (await confirm({title: 'Выйти из Codex?', text: 'Сеанс Codex завершится только в SQL Learn. Прогресс и решения сохранятся.', accept: 'Выйти'})) void reviews.refresh('logout')
    }}><LogOut size={15}/>Выйти из аккаунта</button>}
    <hr/>
    <h3>Модель проверки</h3>
    {models.length ? <>
      <label className="select-setting">Модель
        <select value={settings.model} disabled={!idle || !!login} onChange={e => set(e.target.value, '')}>
          <option value="">Автоматически · {(models.find(m => m.isDefault) ?? models[0]).displayName}</option>
          {!model && <option value={settings.model} disabled>{settings.model} · недоступна</option>}
          {models.map(m => <option key={m.model} value={m.model}>{m.displayName}</option>)}
        </select>
      </label>
      {model && <div className="model-description">{model.model}{model.description && ` · ${model.description}`}</div>}
      <label className="select-setting">Глубина рассуждения (effort)
        <select value={settings.effort} disabled={!idle || !!login || !model || !levels.length} onChange={e => set(settings.model, e.target.value)}>
          <option value="">По умолчанию{model?.defaultReasoningEffort && ` · ${model.defaultReasoningEffort}`}</option>
          {settings.effort && !valid && <option value={settings.effort} disabled>{settings.effort} · недоступно</option>}
          {levels.map(v => <option key={v.reasoningEffort} value={v.reasoningEffort}>{v.reasoningEffort}</option>)}
        </select>
      </label>
      {valid && <div className="model-description">{levels.find(l => l.reasoningEffort === effort)?.description}</div>}
      {!valid && <p className="warn-text">Эти настройки недоступны. <button className="link" onClick={() => set('', '')}>Использовать настройки Codex</button></p>}
    </> : <p className="sub">{loading ? 'Загружаем список моделей…' : 'После входа обнови список моделей. Codex CLI сообщит, какие настройки доступны для каждой модели.'}</p>}
    <p className="sub">Тренажёр сохранит модель и глубину рассуждения в профиле. Доступные варианты зависят от аккаунта. Чем подробнее разбор, тем дольше может идти проверка и тем быстрее расходуется лимит аккаунта.</p>
    <hr/>
    <p>После подтверждения тренажёр отправит в Codex ответ, условия, материалы урока, критерии проверки и схему учебной базы. К ответу можно приложить фрагмент результата. Для нового урока укажи тему. Для пересдачи Codex получит условия и отзыв, а прошлые решения только с твоего согласия. Каждый запрос открывает отдельный временный диалог.</p>
  </div>
}
