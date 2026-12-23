import type {Preview} from '@storybook/react-vite';
import {GlobalTheme} from '@carbon/react';
import '../src/styles.scss';
const preview:Preview={globalTypes:{theme:{description:'Tema',toolbar:{icon:'paintbrush',items:[{value:'g100',title:'Escuro'},{value:'g10',title:'Claro'}]}}},initialGlobals:{theme:'g100'},decorators:[(Story,context)=>{const theme=context.globals.theme==='g10'?'g10':'g100';document.documentElement.dataset.theme=theme;return <GlobalTheme theme={theme}><div style={{background:'var(--cds-background)',color:'var(--cds-text-primary)',padding:24}}><Story/></div></GlobalTheme>}]};export default preview;
