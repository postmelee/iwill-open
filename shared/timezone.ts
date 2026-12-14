export const DEFAULT_TIMEZONE='Asia/Seoul';
export function validTimezone(value:unknown):value is string {
 if(typeof value!=='string'||!value||/^[+-]/.test(value))return false;
 try {new Intl.DateTimeFormat('en',{timeZone:value});return true;}catch{return false;}
}
export function browserTimezone(){
 try {const zone=Intl.DateTimeFormat().resolvedOptions().timeZone;return validTimezone(zone)?zone:DEFAULT_TIMEZONE;}catch{return DEFAULT_TIMEZONE;}
}
