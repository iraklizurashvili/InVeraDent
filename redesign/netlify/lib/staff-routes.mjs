import * as clinic from './clinic.mjs';

/** Runs one staff request. The caller has already checked the login. */
export function route(store, method, path, input) {
  const [what, id] = path.split('/');
  const n = /^\d{1,15}$/.test(id ?? '') ? +id : null;
  switch (`${method} ${what}${id === undefined ? '' : '/id'}`) {
    case 'GET overview': return clinic.overview(store, input.from, input.to);
    case 'GET times': return clinic.staffTimes(store, { ...input, except: +input.except || null });
    case 'POST visits': return clinic.addVisit(store, input);
    case 'PATCH visits/id': return clinic.moveVisit(store, n, input);
    case 'DELETE visits/id': return clinic.cancelVisit(store, n);
    case 'POST blocks': return clinic.addBlock(store, input);
    case 'DELETE blocks/id': return clinic.removeBlock(store, n);
    case 'PUT settings': return clinic.saveSettings(store, input);
    default: throw new clinic.Refused(404, 'not_found');
  }
}
