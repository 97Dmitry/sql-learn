import {useEffect, useRef, useState, type ReactNode} from 'react'
import {Dialog, FeedbackProvider, cx, type Question} from '../shared/ui'

type Decision = Question & {resolve: (answer: boolean) => void}

function Toast({text, clear}: {text: string; clear: () => void}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const div = ref.current!
    div.showPopover?.()
    const timeout = window.setTimeout(clear, 3600)
    return () => {window.clearTimeout(timeout); div.hidePopover?.()}
  }, [text])
  return <div className="toast" ref={ref} role="status" popover="manual">{text}</div>
}

export function Feedback({children}: {children: ReactNode}) {
  const [question, ask] = useState<Decision>()
  const [toast, notify] = useState('')
  function confirm(options: Question) {
    return new Promise<boolean>(resolve => ask({...options, resolve}))
  }
  function settle(value: boolean) {question?.resolve(value); ask(undefined)}
  return <FeedbackProvider value={{notify, confirm}}>
    {children}
    {question && <Dialog title={question.title} onClose={() => settle(false)} className="confirm">
      <div className="modal-body"><p>{question.text}</p></div>
      <footer className="modal-actions">
        <button className="btn outline" data-autofocus onClick={() => settle(false)}>Отмена</button>
        <button className={cx('btn', question.danger ? 'danger' : 'primary')} onClick={() => settle(true)}>{question.accept}</button>
      </footer>
    </Dialog>}
    {toast && <Toast text={toast} clear={() => notify('')}/>}
  </FeedbackProvider>
}
