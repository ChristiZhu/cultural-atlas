import {createGallery} from './gallery.js';
import {createSharing} from './share.js';
export function createCommunity({navigate,openDetail,closeDetail}){
  const gallery=createGallery({navigate,openDetail,closeDetail});
  const share=createSharing({onPublished:async id=>{gallery.reset();await navigate('community');openDetail(id);}});
  return {
    setSaved:share.setSaved,share:share.open,enter:gallery.enter,showDetail:gallery.showDetail,
    restore(detail){share.close();if(!detail)gallery.close();},
  };
}
