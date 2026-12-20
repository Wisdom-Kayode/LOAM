import './MinutePicker.css'

const numbers = Array.from({length:60}, (_,i)=>String(i).padStart(2,'0'))

export function MinutePicker({value='',onChange}:{value?:string;onChange:(value:string)=>void}) {
  const [hour,minute] = value.split(':')
  const field = (isHour:boolean) => (
    <select aria-label={isHour?'Hour':'Minute'} value={(isHour?hour:minute)||''}
      onChange={event=>{
        const part=event.target.value
        onChange(!part ? '' : isHour ? part+':'+(minute||'00') : (hour||'09')+':'+part)
      }}>
      <option value="">--</option>
      {numbers.slice(0,isHour?24:60).map(n=><option key={n} value={n}>{n}</option>)}
    </select>
  )
  return <div className="loam-minute" role="group" aria-label="Time (24 hour)">
    {field(true)}<span aria-hidden="true">:</span>{field(false)}
  </div>
}
