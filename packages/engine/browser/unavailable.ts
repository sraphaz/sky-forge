const no = (): never => { throw new Error("indisponível no navegador"); };
export { no as readFileSync, no as readdirSync, no as lstatSync, no as gunzipSync };
