// Answers about customers, staff and suppliers.
import { rs } from '../../bill'
import { localDate } from '../../util'
import { day, owedSalary, pick, type Tools, tri } from './shared'

export const peopleTools = {
  async customers(s, c) {
    const f = pick(s.filter, ['due', 'overdue', 'remind', 'vip', 'regular', 'new', 'inactive', 'best', 'most', 'all'], 'all')
    if (f === 'due' || f === 'overdue' || f === 'remind') {
      // sorted by the oldest due date, with a total over everyone
      const x = await c.get('/khata/overdue'),
        l = x.customers.filter((r: any) => f !== 'overdue' || r.overdue),
        sum = l.reduce((t: number, r: any) => t + r.balance, 0)
      return {
        say:
          (l.length
            ? tri(
                c.lang,
                `${l.length} ${l.length === 1 ? 'customer owes' : 'customers owe'} ${rs(sum)}${f === 'overdue' ? ' past the due date' : ''}.`,
                `${l.length} ${l.length === 1 ? 'ग्राहक' : 'ग्राहकों'} पर ${rs(sum)} ${f === 'overdue' ? 'का उधार देर से है' : 'उधार है'}।`,
                `${l.length} ${l.length === 1 ? 'customer' : 'customers'} par ${rs(sum)} ${f === 'overdue' ? 'ka udhaar late hai' : 'udhaar hai'}.`,
              )
            : tri(c.lang, 'No udhaar to collect.', 'वसूलने के लिए कोई उधार नहीं है।', 'Vasoolne ke liye koi udhaar nahi hai.')) +
          (f === 'remind' && l.length
            ? tri(
                c.lang,
                ' I write one message at a time. Say a name, like "remind ' + l[0].name + '".',
                ` मैं एक-एक को मैसेज लिखता हूँ। नाम बोलिए, जैसे "${l[0].name} को याद दिला दो"।`,
                ` Main ek-ek ko message likhta hoon. Naam boliye, jaise "${l[0].name} ko yaad dila do".`,
              )
            : ''),
        card: {
          title: f === 'overdue' ? 'Overdue' : 'Udhaar to collect',
          link: `/customers?segment=${f === 'overdue' ? f : 'due'}`,
          stats: [{ label: 'Total udhaar', paise: sum, tone: sum ? 'red' : 'green' }],
          total: l.length,
          rows: l.slice(0, 10).map((r: any) => ({
            title: r.name,
            sub: day(r.oldest_due, c),
            paise: r.balance,
            tone: r.overdue ? 'red' : 'amber',
            link: `/customers/${r.id}`,
          })),
        },
      }
    }
    if (f === 'best' || f === 'most') {
      const { customers: all } = await c.get(`/customers?limit=10&sort=${f === 'best' ? 'spent' : 'balance'}`),
        of = (r: any) => (f === 'best' ? r.spent : r.balance),
        l = all.filter((r: any) => of(r) > 0),
        t = l[0]
      return {
        focus: t && { kind: 'customer', id: t.id },
        owes: f === 'most' ? t?.balance : undefined,
        say: !t
          ? tri(c.lang, 'Nobody yet.', 'अभी कोई नहीं।', 'Abhi koi nahi.')
          : f === 'best'
            ? tri(
                c.lang,
                `Your best customer is ${t.name}: ${rs(t.spent)} in ${t.visits} visits.`,
                `आपके सबसे अच्छे ग्राहक ${t.name} हैं: ${t.visits} बार में ${rs(t.spent)} की ख़रीदारी।`,
                `Aapke sabse acche customer ${t.name} hain: ${t.visits} baar mein ${rs(t.spent)} ki kharidari.`,
              )
            : tri(
                c.lang,
                `${t.name} owes the most: ${rs(t.balance)}.`,
                `सबसे ज़्यादा उधार ${t.name} पर है: ${rs(t.balance)}।`,
                `Sabse zyada udhaar ${t.name} par hai: ${rs(t.balance)}.`,
              ),
        card: {
          title: f === 'best' ? 'Best customers' : 'Udhaar to collect',
          link: '/customers',
          stats: [],
          rows: l.map((r: any) => ({ title: r.name, paise: of(r), tone: f === 'most' ? 'red' : undefined, link: `/customers/${r.id}` })),
        },
      }
    }
    const x = await c.get(`/customers?limit=10${f === 'all' ? '' : `&segment=${f}`}`)
    return {
      say: tri(c.lang, `${x.total} ${f === 'all' ? '' : f + ' '}customers.`, `${x.total} ग्राहक।`, `${x.total} customers.`),
      card: {
        title: 'Customers',
        link: `/customers${f === 'all' ? '' : `?segment=${f}`}`,
        stats: [],
        total: x.total,
        rows: x.customers.map((r: any) => ({ title: r.name, sub: day(r.last_visit, c), paise: r.spent, link: `/customers/${r.id}` })),
      },
    }
  },
  async suppliers(_s, c) {
    const l = [...(await c.get('/suppliers')).suppliers].sort((a, b) => (b.owed ?? 0) - (a.owed ?? 0)),
      sum = l.reduce((t, r) => t + (r.owed ?? 0), 0)
    return {
      say: tri(c.lang, `You owe ${rs(sum)} to suppliers.`, `सप्लायरों को ${rs(sum)} देने हैं।`, `Suppliers ko ${rs(sum)} dene hain.`),
      card: {
        title: 'Suppliers',
        link: '/purchases',
        stats: [{ label: 'You owe', paise: sum, tone: sum ? 'red' : 'green' }],
        total: l.length,
        rows: l.slice(0, 10).map(r => ({ title: r.name, sub: r.mobile || undefined, paise: r.owed ?? 0 })),
      },
    }
  },
  async employees(s, c) {
    const x = await c.get('/employees'),
      l = x.employees.filter((e: any) => e.status === 'active'),
      today = localDate(c.tz)
    if (['present', 'absent', 'salary_due'].includes(s.filter ?? '')) {
      const all: any[] = await Promise.all(l.slice(0, 40).map((e: any) => c.get(`/employees/${e.id}`))) // shortcut: the first 40 people
      if (s.filter === 'salary_due') {
        const due = all.map(p => ({ name: p.employee.name, left: owedSalary(p.employee, p.payments, today) ?? 0 })).filter(p => p.left > 0),
          sum = due.reduce((t, p) => t + p.left, 0)
        return {
          say: due.length
            ? tri(
                c.lang,
                `${rs(sum)} of this month's salary is left to pay: ${due
                  .slice(0, 3)
                  .map(p => `${p.name} ${rs(p.left)}`)
                  .join(', ')}.`,
                `इस महीने की ${rs(sum)} सैलरी देनी बाकी है: ${due
                  .slice(0, 3)
                  .map(p => `${p.name} ${rs(p.left)}`)
                  .join(', ')}।`,
                `Is mahine ki ${rs(sum)} salary deni baki hai: ${due
                  .slice(0, 3)
                  .map(p => `${p.name} ${rs(p.left)}`)
                  .join(', ')}.`,
              )
            : tri(
                c.lang,
                'No salary is left to pay this month.',
                'इस महीने किसी की सैलरी बाकी नहीं है।',
                'Is mahine kisi ki salary baki nahi hai.',
              ),
          card: { title: 'Salary', link: '/employees', stats: [], rows: due.map(p => ({ title: p.name, paise: p.left, tone: 'red' })) },
        }
      }
      const status = all.map(p => ({
        name: p.employee.name as string,
        s: p.attendance.find((a: any) => a.day === today)?.status as string | undefined,
      }))
      const here = status.filter(p => p.s === 'present' || p.s === 'half_day').map(p => p.name),
        away = status.filter(p => p.s === 'absent' || p.s === 'leave').map(p => p.name),
        open = status.filter(p => !p.s).map(p => p.name),
        names = (a: string[]) => a.slice(0, 5).join(', ')
      const main = s.filter === 'present' ? here : away
      return {
        say: [
          main.length
            ? s.filter === 'present'
              ? tri(c.lang, `Here today: ${names(here)}.`, `आज आए हैं: ${names(here)}।`, `Aaj aaye hain: ${names(here)}.`)
              : tri(c.lang, `Not here today: ${names(away)}.`, `आज नहीं आए: ${names(away)}।`, `Aaj nahi aaye: ${names(away)}.`)
            : s.filter === 'present'
              ? tri(c.lang, 'Nobody is marked present today.', 'आज किसी की हाज़िरी नहीं लगी है।', 'Aaj kisi ki haziri nahi lagi hai.')
              : tri(c.lang, 'Nobody is marked absent today.', 'आज किसी की छुट्टी नहीं लिखी है।', 'Aaj kisi ki chhutti nahi likhi hai.'),
          open.length && open.length < status.length
            ? tri(
                c.lang,
                `Not marked yet: ${names(open)}.`,
                `इनकी हाज़िरी अभी नहीं लगी: ${names(open)}।`,
                `Inki haziri abhi nahi lagi: ${names(open)}.`,
              )
            : '',
        ]
          .filter(Boolean)
          .join(' '),
        card: {
          title: 'Attendance',
          link: '/employees',
          stats: [],
          rows: status.map(p => ({
            title: p.name,
            text: p.s ? { present: 'Present', half_day: 'Half day', absent: 'Absent', leave: 'Leave' }[p.s] : '-',
            tone: p.s === 'present' ? 'green' : p.s === 'absent' ? 'red' : undefined,
          })),
        },
      }
    }
    const pay = l.reduce((t: number, e: any) => t + (e.salary_type === 'monthly' ? (e.salary_paise ?? 0) : 0), 0)
    if (c.asked?.some(w => w === 'salary' || w === 'expense') && pay)
      return {
        say: tri(
          c.lang,
          `Salaries come to ${rs(pay)} a month for ${l.length} people.`,
          `${l.length} लोगों की सैलरी महीने की ${rs(pay)} है।`,
          `${l.length} logon ki salary mahine ki ${rs(pay)} hai.`,
        ),
        card: {
          title: 'Employees',
          link: '/employees',
          stats: [],
          total: l.length,
          rows: l.slice(0, 10).map((e: any) => ({ title: e.name, sub: e.role, paise: e.salary_paise ?? 0 })),
        },
      }
    return {
      say: tri(c.lang, `${x.active} employees are active.`, `${x.active} कर्मचारी काम पर हैं।`, `${x.active} employee active hain.`),
      card: {
        title: 'Employees',
        link: '/employees',
        stats: [],
        total: l.length,
        rows: l
          .slice(0, 10)
          .map((e: any) => ({ title: e.name, sub: e.role, ...(e.salary_paise === undefined ? {} : { paise: e.salary_paise }) })),
      },
    }
  },
  async whatsapp(_s, c) {
    const { logs } = await c.get('/whatsapp/logs?limit=10')
    return {
      say: logs.length
        ? tri(
            c.lang,
            `Last ${logs.length} WhatsApp messages.`,
            `पिछले ${logs.length} WhatsApp संदेश।`,
            `Pichle ${logs.length} WhatsApp message.`,
          )
        : tri(c.lang, 'No WhatsApp messages yet.', 'अभी कोई WhatsApp संदेश नहीं।', 'Abhi koi WhatsApp message nahi.'),
      card: {
        title: 'WhatsApp',
        stats: [],
        rows: logs.map((l: any) => ({
          title: c.entities.find(e => e.kind === 'customer' && e.id === l.customer_id)?.name ?? l.to_mobile,
          sub: day(l.created_at, c),
          text: l.status,
          tone: l.status === 'failed' ? 'red' : undefined,
        })),
      },
    }
  },
} satisfies Partial<Tools>
