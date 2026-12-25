import type {ImgHTMLAttributes} from 'react'

/** A photo of any orientation shown whole. The space beside it is a soft copy of the same photo, never empty strips. */
export function WholePhoto({className='',...img}:ImgHTMLAttributes<HTMLImageElement>){
 return <>
  <img aria-hidden="true" alt="" src={img.src} srcSet={img.srcSet} sizes={img.sizes} loading={img.loading} data-photo-backdrop=""
   className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-xl"/>
  <img {...img} className={'relative h-full w-full object-contain '+className}/>
 </>
}
