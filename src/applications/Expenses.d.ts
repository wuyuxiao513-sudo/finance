import type {PaymentData,Save} from '../PaymentCenter';
import type {Role} from './ledger';
export default function Expenses(props:{
 page:string;role:Role;ledger:PaymentData;save:Save;busy:boolean;paymentId:string;
 go:(page:'create'|'approvals'|'categories'|'permissions'|'payment_center'|'expense_summary')=>void;
 simulated:boolean;preview:(role:Role)=>void;flash:(message:string)=>void;
}):import('react').ReactElement;
