export const templates = {
    Montage: ['Mått verifierade', 'Etablerare bokad', 'Material beställt', 'Leverans bekräftad', 'Montage genomfört', 'Fakturerat'],
    Leverans: ['Material tillgängligt', 'Varor packade', 'Transport bokad', 'Kund informerad', 'Levererat'],
    Service: ['Kund kontaktad', 'Fel identifierat', 'Reservdelar beställda', 'Service genomförd'],
    Platsbesök: ['Tid bokad', 'Underlag förberett', 'Besök genomfört', 'Kund kontaktad efter besöket'],
    Mätning: ['Tid bokad', 'Mått tagna', 'Skiss uppdaterad'],
    Hämtning: ['Hämtning bokad', 'Varor hämtade', 'Lager uppdaterat'],
    Internt: []
}
export const types = Object.keys(templates)
export const groups = {
    week: 'Vecka', status: 'Status', contractor: 'Etablerare', owner: 'Ansvarig', type: 'Projekttyp'
}
export const options = {
    status: ['Preliminär', 'Väntar på material', 'Bekräftad', 'Pågående', 'Klar för fakturering', 'Avslutad'],
    contractor: ['Ej tilldelad', 'Stabil', 'Tavi'],
    owner: ['Ej tilldelad', 'Johan', 'Erik', 'Info'],
    type: types
}
export type Group = keyof typeof groups
export function day(date: Date, delta = 0) {
    const d = new Date(date)
    d.setDate(d.getDate() + delta)
    return d.toLocaleDateString('sv-SE')
}
export function monday(date: Date) {
    return day(date, 1 - (date.getDay() || 7))
}
export const parse = (s: string) => new Date(s + 'T12:00:00')
export const current = monday(new Date())
export const week = (offset: number) => day(parse(current), 7 * offset)
export function weekLabel(start: string) {
    if (!start) return 'Ej planerade'
    const thursday = parse(day(parse(start), 3))
    const year = thursday.getFullYear()
    const first = parse(monday(new Date(year, 0, 4)))
    return 'Vecka ' + (1 + Math.round((parse(start).getTime() - first.getTime()) / 604800000))
}
export const shortDate = (s: string) => parse(s).toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' }).replace('.', '')
export function range(s: string) {
    const end = day(parse(s), 6)
    return (s.slice(0,7) === end.slice(0,7) ? parse(s).getDate() : shortDate(s)) + '–' + shortDate(end)
}
export function tasks(type: string, done = 0) {
    return templates[type as keyof typeof templates].map((text, i) => ({text, done: i < done}))
}
export function blank() {
    return {
        id: '', title: '', city: '', product: '', type: 'Montage', contractor: options.contractor[0],
        owner: options.owner[0], week: '', date: '', status: options.status[0], priority: 'Normal',
        notes: '', contact: '', quote: '', tasks: tasks('Montage')
    }
}
export type Project = ReturnType<typeof blank>
export function sample(): Project[] {
    const rows: [number,number,string,string,string,number,number,number,number, string?, number?][] = [
        [-1,0,'Grand Hotel','Göteborg','ClickitUp · 12 sektioner',0,1,1,2,'Hög'],
        [-1,3,'Villa Strand','Båstad','Uteservering',0,2,0,1],
        [-1,1,'Café Linné','Lund','BaHaMa · 3 parasoll',0,0,0,0],
        [0,1,'Restaurang Kajen','Malmö','BaHaMa · 6 parasoll',2,2,0,4,'Normal',4],
        [0,0,'Hotell Havsbaden','Falkenberg','ClickitUp · 18 sektioner',3,1,1,4],
        [0,2,'Bistro Park','Helsingborg','Byte av parasollduk',4,2,2,4],
        [1,0,'Strandpaviljongen','Varberg','ClickitUp · 8 sektioner',2,1,2,3,'Normal',1],
        [1,4,'Brasserie Torget','Göteborg','Glasräcke till terrass',0,2,0,1],
        [1,1,'Hotel Öresund','Landskrona','4 markfästen',1,3,0,1],
        [2,2,'Mölle Hamnkrog','Mölle','Service av vindskydd',0,2,1,1],
        [2,3,'Kallbadhuset','Malmö','Ny uteservering',2,1,0,2,'Normal',0],
        [3,5,'Café Flora','Lund','Vinterförvaring',0,3,0,0]
    ]
    return rows.map(([w,t,title,city,product,s,o,c,n,priority,d],i) => ({
        ...blank(), id: String(i+1), title, city, product, type: types[t], status: options.status[s],
        owner: options.owner[o], contractor: options.contractor[c], tasks: tasks(types[t],n),
        priority: priority || 'Normal', week: w < 0 ? '' : week(w), date: d == null ? '' : day(parse(week(w)),d),
        quote: [0,1].includes(t) ? 'BRIXX-260' + (418+i) + ' · v2' : '',
        notes: ['Invänta besked om leverans innan montaget bokas.', 'Träffa kunden vid huvudentrén.', 'Ring kunden före leverans.'][i] || '',
        contact: ['Anna Lind', 'Johan Berg', 'Karin Holm'][i%3]
    }))
}
