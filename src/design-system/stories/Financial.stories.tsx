import type {Meta,StoryObj} from '@storybook/react-vite';
import {Button,Tile} from '@carbon/react';
import {Add,Wallet} from '@carbon/react/icons';
import {formatBRL} from '../../model';
function Summary({income=1500000,expense=1075000}:{income?:number;expense?:number}){
 return <div className="dashboard"><section className="hero"><div className="hero-label"><Wallet size={20}/>Saldo previsto do mês</div><h2>{formatBRL(income-expense)}</h2><div className="hero-split"><div><small>Entradas previstas</small><strong>{formatBRL(income)}</strong></div><div><small>Saídas previstas</small><strong>{formatBRL(expense)}</strong></div></div></section><div className="metrics"><Tile><small>Saldo atual do mês</small><h3>{formatBRL(683000)}</h3></Tile><Tile><small>Contas a pagar</small><h3>{formatBRL(258000)}</h3></Tile></div></div>
}
const meta={title:'Financial/Resumo mensal',component:Summary} satisfies Meta<typeof Summary>;
export default meta;
type Story=StoryObj<typeof meta>;
export const Default:Story={};
export const NegativeBalance:Story={args:{income:100000,expense:250000}};
export const Actions:Story={render:()=> <div className="quick-actions"><Button renderIcon={Add}>Entrada</Button><Button kind="secondary" renderIcon={Add}>Saída</Button></div>};
