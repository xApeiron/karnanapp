# KarnanApp — Karnana Tattoo (BOJA Decreto 71/2017 + Trazabilidad + Facturación)

Aplicación web instalable (**PWA**) diseñada a medida para **Karnana Tattoo** (**100% Local-First y Offline**, sin servidores ni cuotas mensuales). De una sola sesión genera:

1. **Documento oficial de Consentimiento Expreso (`DECRETO 71/2017, 13 DE JUNIO DEL BOJA`)** en 1 página A4 con los datos del establecimiento, aplicadoras con su nº de autorización sanitaria, persona usuaria, representante legal (si es menor), las 7 preguntas oficiales del historial médico y firmas incrustadas.
2. **Hoja oficial `10. TRAZABILIDAD — Documento de trazabilidad`** apaisada con las 6 columnas exigidas por Sanidad (Fecha, Usuaria y teléfono, Actividad Tatuaje, Nombre y firma del aplicador, Marca/Lote/Color del pigmento y Agujas con denominación comercial y lote).
3. **Factura correlativa inmutable en PDF** (y paquete `.zip` trimestral con Excel CSV para gestoría).

* **URL de la App:** https://xapeiron.github.io/karnanapp/
* **Repositorio:** https://github.com/xApeiron/karnanapp

## Ejecutar en local

```bash
npm install
npm run dev
```

## Instalación en el iPhone

1. Abre **https://xapeiron.github.io/karnanapp/** en **Safari**.
2. Toca **Compartir** → **"Añadir a pantalla de inicio"**.
3. Abre el icono **KarnanApp**, entra en **Ajustes** para añadir tu NIF fiscal, dibujar tu firma de aplicadora y elegir tu **PIN de 4 dígitos**.
