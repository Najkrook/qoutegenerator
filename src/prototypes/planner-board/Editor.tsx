import { useEffect, useRef, useState } from 'react'
import { IconCheck, IconListCheck, IconPlus, IconTrash, IconX } from '@tabler/icons-react'
import { current, day, groups, monday, options, parse, range, tasks, week, weekLabel, type Project } from './model'

export function Editor({initial, close, save, remove}: {
    initial: Project, close: () => void, save: (p:Project) => void, remove: () => void
}) {
    const [p, set] = useState(initial)
    const [task, setTask] = useState('')
    const dialog = useRef<HTMLDialogElement>(null)
    useEffect(() => { dialog.current?.showModal() }, [])
    const patch = (change: Partial<Project>) => set({...p, ...change})
    const weeks = [...new Set([current, p.week, ...Array.from({length: 66}, (_,i) => week(i-12))])].filter(Boolean).sort()
    const done = p.tasks.filter(t => t.done).length
    const addTask = () => {
        if (task.trim()) patch({tasks: [...p.tasks, {text:task.trim(), done:false}]})
        setTask('')
    }
    const field = (name: keyof Omit<Project,'tasks'>, label:string) =>
        <label>{label}<input value={p[name]} onChange={e => patch({[name]:e.target.value})}/></label>
    const select = (name: 'type'|'contractor'|'owner'|'status'|'priority') =>
        <label>{name === 'priority' ? 'Prioritet' : groups[name]}
            <select value={p[name]} onChange={e => {
                const value = e.target.value
                const fresh = !p.id && JSON.stringify(p.tasks) === JSON.stringify(tasks(p.type))
                patch(name === 'type' && fresh ? {type:value,tasks:tasks(value)} : {[name]:value})
            }}>{(name === 'priority' ? ['Låg','Normal','Hög'] : options[name]).map(s => <option key={s}>{s}</option>)}</select>
        </label>
    return <dialog ref={dialog} onCancel={close} aria-label="Projektinformation">
        <form onSubmit={e => {
            e.preventDefault()
            if (p.title.trim()) save({...p,title:p.title.trim(),tasks:task.trim() ? [...p.tasks,{text:task.trim(),done:false}] : p.tasks})
        }}>
            <header><h2>{p.id ? 'Redigera projekt' : 'Nytt projekt'}</h2><button className="bare" type="button" aria-label="Stäng" onClick={close}><IconX/></button></header>
            <div className="details">
                <section>
                    <label>Projektnamn<input required autoFocus className="name" value={p.title} onChange={e=>patch({title:e.target.value})}/></label>
                    <div className="pair">{field('city','Ort')}{field('product','Produkt eller uppdrag')}</div>
                    <div className="pair">{field('contact','Kontaktperson och telefon')}{field('quote','Offertreferens')}</div>
                    <label>Anteckningar<textarea rows={2} value={p.notes} onChange={e=>patch({notes:e.target.value})}/></label>
                    <div className="line"><IconListCheck/><b>Checklista</b><span>{done}/{p.tasks.length}</span></div>
                    <progress value={done} max={p.tasks.length || 1}/>
                    {p.tasks.map((t,i) => <div className="line task" key={i}>
                        <label><input type="checkbox" checked={t.done} onChange={()=>patch({tasks:p.tasks.map((item,j)=>i===j ? {...t,done:!t.done} : item)})}/>{t.text}</label>
                        <button className="bare" type="button" aria-label={'Ta bort ' + t.text} onClick={()=>patch({tasks:p.tasks.filter((_,j)=>i!==j)})}><IconX/></button>
                    </div>)}
                    <div className="line"><input placeholder="Ny uppgift" aria-label="Ny uppgift" value={task} onChange={e=>setTask(e.target.value)}
                        onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();addTask()}}}/>
                        <button type="button" aria-label="Lägg till uppgift" onClick={addTask}><IconPlus/></button>
                    </div>
                </section>
                <aside>
                    {select('type')}
                    <label>Vecka<select value={p.week} onChange={e=>patch({week:e.target.value,date:''})}>
                        <option value="">Ej planerad</option>
                        {weeks.map(w=><option key={w} value={w}>{weekLabel(w)} · {range(w)} {day(parse(w),3).slice(0,4)}</option>)}
                    </select></label>
                    <label>Datum (valfritt)<input type="date" value={p.date} onChange={e=>patch({date:e.target.value, week:e.target.value ? monday(parse(e.target.value)) : p.week})}/></label>
                    {select('status')}{select('contractor')}{select('owner')}{select('priority')}
                </aside>
            </div>
            <footer>{p.id && <button className="bare danger" type="button" onClick={remove}><IconTrash/>Ta bort</button>}
                <button type="button" onClick={close}>Avbryt</button>
                <button className="primary" disabled={!p.title.trim()}><IconCheck/>{p.id ? 'Spara' : 'Skapa projekt'}</button>
            </footer>
        </form>
    </dialog>
}
