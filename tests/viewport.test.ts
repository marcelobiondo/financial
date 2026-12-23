import {test} from 'node:test';
import assert from 'node:assert/strict';
import {standaloneScreenHeight} from '../src/design-system/useStandaloneViewport.ts';
import {modalViewport} from '../src/design-system/useModalViewport.ts';

const iphone={userAgent:'iPhone',standalone:true,screenWidth:393,screenHeight:852,layoutWidth:393};

test('iPhone instalado usa a altura completa da tela, sem mover o menu com o teclado',()=>{
 assert.equal(standaloneScreenHeight(iphone),852);
 assert.equal(standaloneScreenHeight({...iphone,layoutWidth:852}),393);
 assert.equal(standaloneScreenHeight({...iphone,screenWidth:852,screenHeight:393,layoutWidth:852}),393);
});
test('Android, navegador normal e janelas que não ocupam a largura da tela preservam o viewport padrão',()=>{
 assert.equal(standaloneScreenHeight({...iphone,userAgent:'Android'}),null);
 assert.equal(standaloneScreenHeight({...iphone,standalone:false}),null);
 assert.equal(standaloneScreenHeight({...iphone,layoutWidth:320}),null);
 assert.equal(standaloneScreenHeight({...iphone,screenHeight:0}),null);
});
test('modal acompanha a área visível ao abrir teclado ou quando WebKit desloca a tela',()=>{
 assert.deepEqual(modalViewport({height:450,offsetTop:70},852),{height:450,top:70});
 assert.deepEqual(modalViewport(null,852),{height:852,top:0});
});
