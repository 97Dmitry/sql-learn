// Data for read-only report tests. These rows never enter the learner's lab.
// Generate CSV in blocks so the copy command doesn't need a 16 MB SQL string.
export const eventTable = `CREATE TABLE sandbox.events (
  event_id bigint PRIMARY KEY, account_id integer NOT NULL,
  occurred_at timestamptz NOT NULL, state text NOT NULL, channel text NOT NULL,
  amount numeric(10,2) NOT NULL, note text
)`

export function eventData(input: number) {
  const blocks: string[] = []
  const start = Date.UTC(2024,0,1)
  for (let b=0; b<200; b++) {
    const rows = []
    for (let i=0; i<1000; i++) {
      const n = 1000*b+i+1
      let account = (i + b * 7 + input * 13) % 1000 + 1
      const k = (i + input * 21) % 100
      const state = k < 80 ? 'ok' : k === 99 ? 'failed' : 'pending'
      if (state === 'failed' && i < 100) account = b % 3 === 0 ? 4 : 5
      const amount = input === 1 ? 100 + i : (n * (input === 2 ? 911 : 17)) % 1000000 + 1
      const time = new Date(start + (n-1)*60000).toISOString()
      const note = (n+input)%10 ? 'заказ '+n : ''
      rows.push([n,account,time,state,state === 'ok' ? 'web' : 'app',amount/100,note].join(','))
    }
    blocks.push(rows.join('\n')+'\n')
  }
  return new Blob(blocks)
}
