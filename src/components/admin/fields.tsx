export function Field({label,name,value='',type='text',required=true,limit=160}:{label:string;name:string;value?:string|number;type?:string;required?:boolean;limit?:number}){
  return <label>{label}<input name={name} type={type} defaultValue={value} maxLength={type==='text'||type==='email'?limit:undefined} required={required}/></label>;
}
export function Choice({label,name,value,options,placeholder,required=true}:{label:string;name:string;value?:string;options:{id:string;name:string}[];placeholder?:string;required?:boolean}){
  return <label>{label}<select name={name} defaultValue={value??''} required={required}>
    {placeholder&&<option value="">{placeholder}</option>}{options.map(option=><option key={option.id} value={option.id}>{option.name}</option>)}
  </select></label>;
}
export function TextArea({label,name,value='',required=false}:{label:string;name:string;value?:string;required?:boolean}){
  return <label>{label}<textarea name={name} defaultValue={value} required={required} maxLength={4000}/></label>;
}
