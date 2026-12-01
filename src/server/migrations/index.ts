import { AddSiteExpenses1796091878705 } from './1796091878705-AddSiteExpenses';
import { AddMachineHire1796031629558 } from './1796031629558-AddMachineHire';
import { AddDocuments1795885748048 } from './1795885748048-AddDocuments';
import { AddSitePlanAndProgress1795863300387 } from './1795863300387-AddSitePlanAndProgress';
import { AddClientPortal1795846150676 } from './1795846150676-AddClientPortal';
import { AddClientRole1795846150675 } from './1795846150675-AddClientRole';
import { AddRepairSite1795746426861 } from './1795746426861-AddRepairSite';
import { AddAuthTokens1795662790405 } from './1795662790405-AddAuthTokens';
import { AddSuppliers1795619862004 } from './1795619862004-AddSuppliers';
import { AddPayroll1795616545991 } from './1795616545991-AddPayroll';
import { AddAttendance1795613627774 } from './1795613627774-AddAttendance';
import { AddMachines1795611735027 } from './1795611735027-AddMachines';
import { AddSites1795605527927 } from './1795605527927-AddSites';
import { AddClients1795603749184 } from './1795603749184-AddClients';
import { AddEmployees1795599572353 } from './1795599572353-AddEmployees';
import { InitAuth1795590758893 } from './1795590758893-InitAuth';
// Register every migration here, in order. `npm run db:migration:generate <Name>` appends automatically.
export const migrations = [
  InitAuth1795590758893,
  AddEmployees1795599572353,
  AddClients1795603749184,
  AddSites1795605527927,
  AddMachines1795611735027,
  AddAttendance1795613627774,
  AddPayroll1795616545991,
  AddSuppliers1795619862004,
  AddAuthTokens1795662790405,
  AddRepairSite1795746426861,
  AddClientRole1795846150675,
  AddClientPortal1795846150676,
  AddSitePlanAndProgress1795863300387,
  AddDocuments1795885748048,
  AddMachineHire1796031629558,
  AddSiteExpenses1796091878705,
];
