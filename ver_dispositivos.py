#!/usr/bin/env python3
"""
ver_dispositivos.py
Consulta en tiempo real en Firebase Firestore (tasa-venezuela-2026) cuántos dispositivos
únicos tienen instalada la aplicación TasaVenezuela (APK / PWA standalone), sin duplicados.

Uso:
  python ver_dispositivos.py          -> Muestra resumen completo de dispositivos instalados y activos
  python ver_dispositivos.py --pin    -> Muestra también el PIN privado para abrir el panel en el teléfono
"""
import hashlib
import json
import os
import sys
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
ADMIN_FILE = os.path.join(BASE_DIR, ".firebase_admin.json")
VET_TZ = timezone(timedelta(hours=-4))


def cargar_credenciales():
    if not os.path.exists(ADMIN_FILE):
        sys.exit("Error: No se encontró .firebase_admin.json en la carpeta del proyecto.")
    with open(ADMIN_FILE, "r", encoding="utf-8") as f:
        return json.load(f)


def verificar_pin_firestore(project_id, api_key, pin):
    key_hash = hashlib.sha256(("tasavzla-admin-v1:" + pin).encode("utf-8")).hexdigest()
    url = f"https://firestore.googleapis.com/v1/projects/{project_id}/databases/(default)/documents/admin_keys/{key_hash}?key={api_key}"
    try:
        with urllib.request.urlopen(url, timeout=15) as r:
            doc = json.loads(r.read().decode("utf-8"))
            return bool(doc.get("fields", {}).get("active", {}).get("booleanValue"))
    except urllib.error.HTTPError as e:
        sys.exit(f"Error verificando llave administrativa en Firestore (HTTP {e.code}).")


def extraer_valor_campo(field_obj):
    if not isinstance(field_obj, dict):
        return None
    if "stringValue" in field_obj:
        return field_obj["stringValue"]
    if "booleanValue" in field_obj:
        return bool(field_obj["booleanValue"])
    if "integerValue" in field_obj:
        return int(field_obj["integerValue"])
    return None


def listar_dispositivos(project_id, api_key):
    dispositivos = []
    page_token = ""
    base_url = f"https://firestore.googleapis.com/v1/projects/{project_id}/databases/(default)/documents/devices"

    while True:
        url = f"{base_url}?pageSize=300&key={api_key}" + (f"&pageToken={page_token}" if page_token else "")
        with urllib.request.urlopen(url, timeout=25) as r:
            data = json.loads(r.read().decode("utf-8"))

        for doc in data.get("documents", []):
            fields = doc.get("fields", {})
            dispositivos.append({
                "deviceId": extraer_valor_campo(fields.get("deviceId")) or doc.get("name", "").split("/")[-1],
                "isInstalled": bool(extraer_valor_campo(fields.get("isInstalled"))),
                "installType": extraer_valor_campo(fields.get("installType")) or "desconocido",
                "platform": extraer_valor_campo(fields.get("platform")) or "Otro",
                "appVersion": extraer_valor_campo(fields.get("appVersion")) or "-",
                "firstSeen": extraer_valor_campo(fields.get("firstSeen")) or "",
                "lastSeen": extraer_valor_campo(fields.get("lastSeen")) or "",
            })

        page_token = data.get("nextPageToken", "")
        if not page_token:
            break

    return dispositivos


def parse_iso(ts_str):
    if not ts_str:
        return None
    try:
        if ts_str.endswith("Z"):
            ts_str = ts_str[:-1] + "+00:00"
        return datetime.fromisoformat(ts_str).astimezone(timezone.utc)
    except Exception:
        return None


def fmt_vet(ts_str):
    dt = parse_iso(ts_str)
    if not dt:
        return "-"
    return dt.astimezone(VET_TZ).strftime("%d/%m/%Y %I:%M %p")


def main():
    creds = cargar_credenciales()
    verificar_pin_firestore(creds["projectId"], creds["apiKey"], creds["pin"])
    dispositivos = listar_dispositivos(creds["projectId"], creds["apiKey"])

    ahora = datetime.now(timezone.utc)
    instalados = [d for d in dispositivos if d["isInstalled"]]
    solo_web = [d for d in dispositivos if not d["isInstalled"]]

    android_inst = sum(1 for d in instalados if "android" in d["platform"].lower())
    ios_inst = sum(1 for d in instalados if "iphone" in d["platform"].lower() or "ipad" in d["platform"].lower() or "ios" in d["platform"].lower())
    otros_inst = len(instalados) - android_inst - ios_inst

    act_24h = 0
    act_7d = 0
    act_30d = 0
    for d in instalados:
        dt = parse_iso(d["lastSeen"])
        if not dt:
            continue
        edad = ahora - dt
        if edad <= timedelta(hours=24):
            act_24h += 1
        if edad <= timedelta(days=7):
            act_7d += 1
        if edad <= timedelta(days=30):
            act_30d += 1

    print("=" * 62)
    print("  REPORTE DE DISPOSITIVOS ÚNICOS — TASAVENEZUELA")
    print("=" * 62)
    print(f"  Dispositivos con la App / APK instalada : {len(instalados)}")
    print(f"    • Android (APK / PWA)                 : {android_inst}")
    print(f"    • iPhone / iPad                       : {ios_inst}")
    print(f"    • PC / Otros                          : {otros_inst}")
    print("-" * 62)
    print(f"  Instalados activos últimas 24 horas     : {act_24h}")
    print(f"  Instalados activos últimos 7 días       : {act_7d}")
    print(f"  Instalados activos últimos 30 días      : {act_30d}")
    print("-" * 62)
    print(f"  Visitantes solo navegador (sin instalar): {len(solo_web)}")
    print(f"  Total general de dispositivos únicos    : {len(dispositivos)}")
    print("=" * 62)

    if instalados:
        recientes = sorted(instalados, key=lambda x: x["lastSeen"], reverse=True)[:10]
        print("\nÚltimos dispositivos instalados activos:")
        for idx, d in enumerate(recientes, 1):
            uid_corto = d["deviceId"][:8]
            print(f"  {idx}. [{uid_corto}…] {d['platform']} ({d['installType']}) | {d['appVersion']} | Última vez: {fmt_vet(d['lastSeen'])}")

    if "--pin" in sys.argv:
        print(f"\n🔐 PIN del panel privado en la app (5 toques en el logo): {creds['pin']}")


if __name__ == "__main__":
    main()
