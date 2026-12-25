export const packagingNames={
  auto:'Match approved artwork or title',
  dvd:'Black DVD',
  bluray:'Blue Blu-ray',
  uhd:'Black UHD',
  clear:'Transparent case',
  steelbook:'SteelBook',
  digipak:'Digipak',
  collector:'Collector’s Edition',
  multidisc:'Multi-disc box',
  television:'TV season box',
  franchise:'Franchise collection'
} as const;

export type Packaging=keyof typeof packagingNames;
export function packagingPreference(value:unknown):Packaging{
  return typeof value==='string'&&Object.hasOwn(packagingNames,value)?value as Packaging:'auto';
}
export function packagingMap(value:unknown):Record<string,Packaging>{
  if(!value||typeof value!=='object'||Array.isArray(value))return {};
  return Object.fromEntries(Object.entries(value).slice(0,300).flatMap(([key,entry])=>{
    const choice=packagingPreference(entry);
    return /^[a-z0-9-]{1,80}$/i.test(key)&&choice!=='auto'?[[key,choice]]:[];
  }));
}
export function packagingOptions(value:Packaging):string{
  return Object.entries(packagingNames).map(([id,label])=>`<option value="${id}" ${id===value?'selected':''}>${label}</option>`).join('');
}
