export interface FrontierWallpaperHost {
  /** The consumer owns all media resolution and preference reads. */
  resolveMedia(mediaId:string):string;
  readMediaId():string;
  defaultFullSize:string;
  defaultSmall:string;
}

const cssUrl = (u: string): string => `url("${u.replace(/"/g, '%22')}")`;

/** Mirrors the wallpaper onto <html> for the theme CSS. */
export function applyFrontierWallpaper(enabled: boolean, css: string): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (enabled && css) root.style.setProperty('--frontier-wallpaper', css);
  else root.style.removeProperty('--frontier-wallpaper');
}

/** Create a host-bound wallpaper controller. No asset paths or account settings are hardcoded. */
export function createFrontierWallpaper(host:FrontierWallpaperHost) {
  function customWallpaperUrl(mediaId:string):string {
    return mediaId ? host.resolveMedia(mediaId) : '';
  }
  function frontierWallpaperUrl(mediaId=host.readMediaId()):string {
    return customWallpaperUrl(mediaId) || host.defaultSmall;
  }
  function frontierWallpaperCss(mediaId=host.readMediaId(),viewportWidth=typeof window==='undefined'?1920:window.innerWidth):string {
    if(mediaId)return cssUrl(frontierWallpaperUrl(mediaId));
    if(viewportWidth<=1024)return cssUrl(host.defaultSmall);
    return `image-set(${cssUrl(host.defaultSmall)} 1x, ${cssUrl(host.defaultFullSize)} 2x)`;
  }
  function interfaceWallpaperCss(frontier:boolean,mediaId:string,viewportWidth?:number):string {
    return mediaId||frontier?frontierWallpaperCss(mediaId,viewportWidth):'';
  }
  function applyInterfaceWallpaper(mediaId:string):void {
    if(typeof document==='undefined')return;
    const root=document.documentElement;
    if(mediaId){
      root.style.setProperty('--interface-wallpaper',cssUrl(customWallpaperUrl(mediaId)));
      root.setAttribute('data-interface-wallpaper','true');
    }else{
      root.style.removeProperty('--interface-wallpaper');
      root.removeAttribute('data-interface-wallpaper');
    }
  }
  return {customWallpaperUrl,frontierWallpaperUrl,frontierWallpaperCss,interfaceWallpaperCss,applyInterfaceWallpaper,applyFrontierWallpaper};
}
