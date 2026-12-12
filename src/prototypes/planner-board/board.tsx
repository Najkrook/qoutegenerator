import { useState, useRef, type DragEvent } from 'react'
import { createRoot } from 'react-dom/client'
import {
    IconHammer, IconTruck, IconTool, IconMapPin, IconRulerMeasure, IconBuildingWarehouse, IconBriefcase,
    IconCalendarWeek, IconLayoutKanban, IconInbox, IconPlus, IconAdjustmentsHorizontal, IconSearch,
    IconFlag3, IconListCheck, IconUsers, IconRestore, IconChevronLeft, IconChevronRight, IconX,
    IconArrowBackUp, IconCalendarEvent, IconCheck, IconGripVertical
} from '@tabler/icons-react'
import { blank, current, groups, options, range, sample, shortDate, tasks, types, week, weekLabel, type Group, type Project } from './model'
import { Editor } from './Editor'
import brand from './brixx.png'
import './board.css'

const key = 'brixx-planner-demo-1'
const icons = [IconHammer, IconTruck, IconTool, IconMapPin, IconRulerMeasure, IconBuildingWarehouse, IconBriefcase]
function read(): Project[] {
    try { return JSON.parse(localStorage.getItem(key) || 'null') || sample() }
    catch { return sample() }
}
function Card({p}: {p:Project}) {
    const index = types.indexOf(p.type)
    const Type = icons[index]
    const done = p.tasks.filter(t=>t.done).length
    return <>
        <span className="line"><span className={'tag type'+index}><Type/>{p.type}</span>
            {p.priority==='Hög' && <span className="urgent" title="Hög prioritet"><IconFlag3/>Hög</span>}
            <IconGripVertical className="grip"/>
        </span>
        <strong>{p.title}</strong>
        {p.city && <span className="location"><IconMapPin/>{p.city}</span>}
        {p.product && <span className="product">{p.product}</span>}
        <span className="line info"><span className={'status s'+options.status.indexOf(p.status)}>{p.status}</span>
            {p.date && <span><IconCalendarEvent/>{shortDate(p.date)}</span>}
        </span>
        <span className="line bottom">
            {p.contractor !== options.contractor[0] && <span><IconUsers/>{p.contractor}</span>}
            {p.tasks.length > 0 && <span className={done===p.tasks.length?'finished':''}><IconListCheck/>{done}/{p.tasks.length}</span>}
            <span className={'avatar a'+options.owner.indexOf(p.owner)} title={'Ansvarig · '+p.owner}>{p.owner==='Ej tilldelad' ? '–' : p.owner.slice(0,2).toUpperCase()}</span>
        </span>
    </>
}

function Board() {
    const [projects,setProjects] = useState(read)
    const [group,groupBy] = useState<Group>('week')
    const [offset,shift] = useState(0)
    const [filters,filter] = useState<Record<string,string>>({})
    const [query,search] = useState('')
    const [expanded,toggle] = useState(false)
    const [editing,edit] = useState<Project|null>(null)
    const [previous,remember] = useState<Project[]|null>(null)
    const [message,tell] = useState('')
    const [local,setLocal] = useState(true)
    const [target,aim] = useState<{value:string,before?:string}|null>(null)
    const board = useRef<HTMLDivElement>(null)
    const drag = useRef('')
    const timer = useRef<number>(0)
    const weekly = group==='week'
    const count = Object.values(filters).filter(Boolean).length
    const visible = projects.filter(p=>Object.entries(filters).every(([k,v])=>!v || p[k]===v)
        && [p.title,p.product,p.contact,p.city,p.owner,p.contractor,p.quote,p.type].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
    const columns = weekly ? ['',...Array.from({length:8},(_,i)=>week(i+offset))] : options[group]
    function navigate(n:number, focusWeek=true) {
        shift(n)
        requestAnimationFrame(()=>{
            const el=board.current
            if(!el) return
            const second=el.children[1] as HTMLElement
            el.scrollLeft=focusWeek && second && el.clientWidth<second.clientWidth*2+20
                ? second.offsetLeft-(el.children[0] as HTMLElement).offsetLeft : 0
        })
    }
    function clear() { filter({}); search('') }
    function commit(next:Project[], text:string) {
        remember(text ? projects : null)
        setProjects(next)
        try { localStorage.setItem(key,JSON.stringify(next)); setLocal(true) } catch { setLocal(false) }
        tell(text)
        clearTimeout(timer.current)
        timer.current = window.setTimeout(()=>tell(''),8000)
        edit(null)
    }
    function add(value='') {
        const p = {...blank(),...Object.fromEntries(Object.entries(filters).filter(([,v])=>v))}
        if(value) p[group]=value
        edit({...p,tasks:tasks(p.type)})
    }
    function save(p:Project) {
        const next = p.id ? projects.map(item=>item.id===p.id?p:item) : [{...p,id:String(Date.now())},...projects]
        commit(next,p.id?'Projektet sparades':'Projektet skapades')
        if(weekly && (!columns.includes(p.week) || editing?.week!==p.week)) {
            if(p.week) navigate(Math.round((Date.parse(p.week)-Date.parse(current))/604800000))
            else navigate(offset,false)
        }
        if(Object.entries(filters).some(([k,v])=>v && p[k]!==v) || query) clear()
    }
    function position(e:DragEvent<HTMLElement>,value:string) {
        const items=Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[data-card]'))
        const before=items.find(item=>{
            const rect=item.getBoundingClientRect()
            return item.dataset.card!==drag.current && e.clientY<rect.top+rect.height/2
        })?.dataset.card
        return {value,before}
    }
    function drop(e:DragEvent<HTMLElement>,value:string) {
        e.preventDefault()
        const p=projects.find(item=>item.id===drag.current)
        aim(null)
        if(!p) return
        const {before}=position(e,value)
        drag.current=''
        const next=projects.filter(item=>item!==p)
        const moved={...p,[group]:value,date:weekly && value!==p.week?'':p.date}
        next.splice(before ? next.findIndex(item=>item.id===before) : next.length,0,moved)
        if(filters[group] && filters[group]!==value) filter({...filters,[group]:''})
        commit(next,p.date && !moved.date ? 'Projektet flyttades och datumet togs bort' : 'Projektet flyttades')
    }
    return <>
        <header className="top"><img alt="BRIXX" src={brand}/><span className="demo">Prototyp</span>
            <span className="space"/><span className="local">{local?'Endast lokala testdata':'Ändringar sparas bara i fliken'}</span>
            <button className="bare" onClick={()=>{commit(sample(),'Exempelprojekten återställdes'); clear();groupBy('week');navigate(0,false)}}><IconRestore/>Återställ</button>
        </header>
        <main>
            <div className="heading"><h1>Projektplanerare</h1><button className="primary" onClick={()=>add()}><IconPlus/>Nytt projekt</button></div>
            <div className="toolbar">
                <label className="search"><IconSearch/><input type="search" aria-label="Sök projekt" placeholder="Sök projekt..." value={query} onChange={e=>search(e.target.value)}/></label>
                <button aria-pressed={expanded} onClick={()=>toggle(!expanded)}><IconAdjustmentsHorizontal/>Filter {count||''}</button>
                <label className="group"><IconLayoutKanban/><select aria-label="Gruppera efter" value={group} onChange={e=>{groupBy(e.target.value as Group);board.current?.scrollTo(0,0)}}>
                    {Object.entries(groups).map(([k,v])=><option key={k} value={k}>{k==='week'?'Veckoplanering':v}</option>)}
                </select></label>
                {(count>0 || query) && <button className="bare" onClick={clear}><IconX/>Rensa</button>}
                {weekly && <div className="navigation"><button aria-label="Föregående vecka" onClick={()=>navigate(offset-1)}><IconChevronLeft/></button>
                    <button onClick={()=>navigate(0)}><IconCalendarWeek/>Denna vecka</button>
                    <button aria-label="Nästa vecka" onClick={()=>navigate(offset+1)}><IconChevronRight/></button></div>}
            </div>
            {expanded && <div className="filters">{Object.entries(options).map(([k,values])=>
                <label key={k}>{groups[k]}<select value={filters[k]||''} onChange={e=>filter({...filters,[k]:e.target.value})}><option value="">Alla</option>{values.map(v=><option key={v}>{v}</option>)}</select></label>)}</div>}
            {(query||count>0) && <div className="result">{visible.length} träffar i alla veckor
                {weekly && visible.filter(p=>p.week).map(p=><button key={p.id} onClick={()=>edit(p)}>{p.title} · {weekLabel(p.week)}</button>)}</div>}
            <div className="board" ref={board}>
                {columns.map(value=>{
                    const list=visible.filter(p=>p[group]===value)
                    const title=weekly?weekLabel(value):value
                    const over=target?.value===value
                    return <section key={group+value} className={'column '+(value===current?'now ':'')+(over?'over':'')}
                        onDragOver={e=>{
                            if(!drag.current) return
                            e.preventDefault()
                            const dest=position(e,value)
                            if(!over||target?.before!==dest.before) aim(dest)
                            const el=board.current!
                            const r=el.getBoundingClientRect()
                            if(e.clientX>r.right-35) el.scrollLeft+=22
                            if(e.clientX<r.left+35) el.scrollLeft-=22
                        }} onDrop={e=>drop(e,value)}>
                        <div className="columnHead">
                            <div><h2>{!value && <IconInbox/>}{title}<small>{list.length}</small></h2>
                            {weekly && <div className="range">{value ? range(value) + (value===current?' · Denna vecka':'') : 'Saknar vecka'}</div>}</div>
                            <button className="bare" aria-label={'Nytt projekt i '+title} onClick={()=>add(value)}><IconPlus/></button>
                        </div>
                        {list.map(p=><button data-card={p.id} key={p.id} draggable className={'card '+(over && target?.before===p.id?'before':'')}
                            onClick={()=>edit(p)} onDragStart={e=>{drag.current=p.id;e.dataTransfer.setData('text/plain',p.id); e.dataTransfer.effectAllowed='move'}}
                            onDragEnd={()=>{drag.current='';aim(null)}}>
                            <Card p={p}/>
                            {!weekly && <span className="when"><IconCalendarWeek/>{weekLabel(p.week)} {p.week && ' · '+ range(p.week)}</span>}
                        </button>)}
                        <button className={'add '+(over&&!target?.before?'before':'')} onClick={()=>add(value)}><IconPlus/>Lägg till projekt</button>
                    </section>
                })}
            </div>
        </main>
        {editing && <Editor initial={editing} close={()=>edit(null)} save={save} remove={()=>commit(projects.filter(p=>p.id!==editing.id),'Projektet togs bort')}/>}
        {message && previous && <div className="notice" role="status"><IconCheck/>{message}<button onClick={()=>commit(previous,'')}><IconArrowBackUp/>Ångra</button><button aria-label="Stäng meddelande" onClick={()=>tell('')}><IconX/></button></div>}
    </>
}
createRoot(document.getElementById('root')!).render(<Board/>)
