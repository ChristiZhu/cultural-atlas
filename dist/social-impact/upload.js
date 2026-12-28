// The hosted portal accepts only bounded, metadata-free images. Local Node
// previews use Sharp instead. Nothing is uploaded until all photos decode.
export async function preparePhotos(form){
  const files=form.getAll('photos');
  form.delete('photos');
  try{
    for(const file of files){
      if(!file.size||file.size>8388608||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error();
      const image=await createImageBitmap(file,{imageOrientation:'from-image'});
      try{
        if(image.width*image.height>24000000||Math.max(image.width,image.height)>8000)throw Error();
        for(const [field,limit,quality] of [['photos',2000,.87],['thumbs',640,.8]]){
          const canvas=document.createElement('canvas');
          const scale=Math.min(1,limit/Math.max(image.width,image.height));
          canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
          const context=canvas.getContext('2d',{alpha:false});
          context.fillStyle='white';context.fillRect(0,0,canvas.width,canvas.height);
          context.drawImage(image,0,0,canvas.width,canvas.height);
          const encode=mime=>new Promise(resolve=>canvas.toBlob(resolve,mime,quality));
          let result=await encode('image/webp');
          if(result?.type!=='image/webp')result=await encode('image/jpeg');
          canvas.width=canvas.height=0;
          if(!result?.size||result.size>8388608)throw Error();
          form.append(field,result,result.type==='image/webp'?'image.webp':'image.jpg');
        }
      }finally{image.close()}
    }
  }catch{throw Object.assign(Error('Unable to prepare a photo'),{code:'photo'})}
}
