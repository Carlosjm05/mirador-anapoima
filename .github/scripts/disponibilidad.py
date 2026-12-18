"""Actualiza la disponibilidad de los lotes con la hoja del proyecto.

GitHub lo corre solo todos los días (.github/workflows/disponibilidad.yml). También se puede correr a mano
desde la raíz del repositorio:  python -I .github/scripts/disponibilidad.py

Solo cambia el estado y el área de cada lote, la fecha de la consulta y los contadores de la página.
Si la hoja no responde o trae algo que no cuadra (lotes de más o de menos, un estado desconocido),
sale con error y no toca nada: el sitio sigue mostrando la última disponibilidad buena.

Los lotes de «confirmados.vendidos» (en datos/lotes.js) salen siempre como vendidos, diga lo que diga la hoja: son
ventas que confirmó el proyecto y que la hoja aún no tiene. Los de «confirmados.disponibles» salen disponibles mientras la
hoja no los ponga «Vendido». Las dos listas se cambian en rediseno/herramientas/datos.py.
"""
import datetime, html, json, os, re, sys, time, urllib.request

HOJA = 'https://disponibilidad.condominiomiradordeanapoima.com/api/getLotes?sheet=S_COLIBRI'
ESTADOS = {'Disponible', 'Separado', 'Vendido', 'No disponible'}
MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto',
         'septiembre', 'octubre', 'noviembre', 'diciembre']
RAIZ = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
RUTA_DATOS = os.path.join(RAIZ, 'datos', 'lotes.js')
RUTA_PAGINA = os.path.join(RAIZ, 'index.html')


def fallar(motivo):
    print('NO SE ACTUALIZÓ:', motivo)
    sys.exit(1)


def bajar_hoja():
    pedido = urllib.request.Request(HOJA, headers={
        'User-Agent': 'Mozilla/5.0 (compatible; MiradorDisponibilidad/1.0)', 'Accept': 'application/json'})
    ultimo = None
    for intento in range(3):
        try:
            with urllib.request.urlopen(pedido, timeout=60) as r:
                return json.loads(r.read().decode('utf-8'))
        except Exception as e:  # red caída, servidor lento o respuesta que no es JSON
            ultimo = e
            time.sleep(20 * (intento + 1))
    fallar(f'la hoja no respondió ({ultimo})')


def leer(ruta):
    with open(ruta, encoding='utf-8', newline='') as f:
        return f.read()


def escribir(ruta, texto):
    with open(ruta, 'w', encoding='utf-8', newline='') as f:
        f.write(texto)


def main():
    filas = bajar_hoja()
    if not isinstance(filas, list) or not filas:
        fallar('la hoja no trajo una lista de lotes')

    js = leer(RUTA_DATOS)
    prefijo, sufijo = 'window.MIRADOR=', ';'
    D = json.loads(js[js.index('{'):js.rindex('}') + 1])
    por_n = {l['n']: l for l in D['lotes']}

    hoja = {}
    for fila in filas:
        try:
            n, area, estado = int(str(fila[0]).strip()), int(str(fila[1]).strip().replace('.', '')), str(fila[3]).strip()
        except (ValueError, IndexError, TypeError):
            fallar(f'fila que no se entiende: {fila!r}')
        if estado not in ESTADOS:
            fallar(f'el lote {n} trae un estado desconocido: «{estado}»')
        if not 300 <= area <= 20000:
            fallar(f'el lote {n} trae un área rara: {area} m²')
        hoja[n] = (area, estado)
    if set(hoja) != set(por_n):
        fallar(f'la hoja trae otros lotes: sobran {sorted(set(hoja) - set(por_n))}, faltan {sorted(set(por_n) - set(hoja))}')

    # ventas confirmadas por el proyecto que la hoja todavía no refleja
    vendidos = D.get('confirmados', {}).get('vendidos', [])
    libres = D.get('confirmados', {}).get('disponibles', [])
    if (set(vendidos) | set(libres)) - set(por_n):
        fallar(f'hay lotes confirmados que no existen: {sorted((set(vendidos) | set(libres)) - set(por_n))}')
    if set(vendidos) & set(libres):
        fallar(f'hay lotes confirmados como vendidos y disponibles a la vez: {sorted(set(vendidos) & set(libres))}')
    atrasados = [n for n in sorted(vendidos) if hoja[n][1] != 'Vendido']
    for n in atrasados:
        hoja[n] = (hoja[n][0], 'Vendido')
    liberados = [n for n in sorted(libres) if hoja[n][1] not in ('Disponible', 'Vendido')]
    for n in liberados:
        hoja[n] = (hoja[n][0], 'Disponible')

    cambios = []
    for n in sorted(por_n):
        l = por_n[n]
        area, estado = hoja[n]
        if l['estado'] != estado:
            cambios.append(f'Lote {n}: {l["estado"]} → {estado}')
            l['estado'] = estado
        if l['area'] != area:
            cambios.append(f'Lote {n}: {l["area"]} m² → {area} m²')
            l['area'] = area

    hoy = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=-5))).date()  # hora de Colombia
    D['fecha'] = hoy.isoformat()
    nuevo_js = prefijo + json.dumps(D, ensure_ascii=False, separators=(',', ':')) + sufijo + '\n'

    # la página trae los mismos números escritos, para que no cambien al cargar
    lotes = sorted(D['lotes'], key=lambda l: l['n'])
    cuenta = {'total': len(lotes)}
    for l in lotes:
        cuenta[l['estado']] = cuenta.get(l['estado'], 0) + 1
    areas = [l['area'] for l in lotes]
    miles = lambda x: f'{x:,}'.replace(',', '.')
    fecha = f'{hoy.day} de {MESES[hoy.month - 1]} de {hoy.year}'
    barra = ''.join(f'<i data-e="{html.escape(l["estado"])}"></i>' for l in lotes)

    p = leer(RUTA_PAGINA)
    reglas = [
        (r'data-cuenta="([^"]+)">\d+<', lambda m: f'data-cuenta="{m.group(1)}">{cuenta.get(m.group(1), 0)}<'),
        (r'(<span data-fecha>)[^<]*(</span>)', lambda m: m.group(1) + fecha + m.group(2)),
        (r'(<span data-rango-areas>)[^<]*(</span>)', lambda m: f'{m.group(1)}De {miles(min(areas))} a {miles(max(areas))} m²{m.group(2)}'),
        (r'(<span class="barra70" data-barra70 aria-hidden="true" style="grid-template-columns:repeat\()\d+(,1fr\)">)(?:<i data-e="[^"]*"></i>)*(</span>)',
         lambda m: f'{m.group(1)}{(len(lotes) + 1) // 2}{m.group(2)}{barra}{m.group(3)}'),
        # el navegador vuelve a pedir los datos cuando cambian
        (r'(datos/lotes\.js\?v=)[^"]*', lambda m: m.group(1) + hoy.strftime('%Y%m%d')),
    ]
    for patron, cambio in reglas:
        p, veces = re.subn(patron, cambio, p)
        if not veces:
            fallar(f'no encontré en index.html: {patron[:60]}')
    # los dos archivos se escriben al final, cuando todo cuadró
    escribir(RUTA_DATOS, nuevo_js)
    escribir(RUTA_PAGINA, p)

    resumen = [f'Disponibilidad del {fecha}: ' + ', '.join(f'{v} {k.lower()}' for k, v in cuenta.items() if k != 'total')]
    resumen += cambios or ['Sin cambios de estado ni de área frente a la versión anterior.']
    if atrasados:
        resumen.append('La hoja está atrasada: estos lotes se publican como vendidos, pero en la hoja no lo están: '
                       + ', '.join(map(str, atrasados)))
    if liberados:
        resumen.append('Estos lotes se publican disponibles porque lo confirmó el proyecto, pero la hoja dice otra cosa: '
                       + ', '.join(map(str, liberados)))
    print('\n'.join(resumen))
    if os.environ.get('GITHUB_STEP_SUMMARY'):
        with open(os.environ['GITHUB_STEP_SUMMARY'], 'a', encoding='utf-8') as f:
            f.write('\n\n'.join(resumen) + '\n')


if __name__ == '__main__':
    main()
