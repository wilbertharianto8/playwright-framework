"""Convert the PCAPI YAKAP 2.0 Data Dictionary and Library Reference workbooks to JSON.

Usage: python3 -I scripts/yakap2-dd-to-json.py <data_dictionary.xlsx> <library_reference.xlsx>
Writes tests/yakap2/spec/data/{dictionary,library}.json.
"""
import json, re, sys, pathlib, openpyxl

dd_path, lib_path = sys.argv[1], sys.argv[2]
out = pathlib.Path(__file__).resolve().parent.parent / 'tests/yakap2/spec/data'
s = lambda v: None if v is None else str(v).strip()

wb = openpyxl.load_workbook(dd_path, read_only=True, data_only=True)
forms = {}
for name in wb.sheetnames:
    if not name.startswith('Annex '):
        continue
    rows = list(wb[name].iter_rows(values_only=True))
    hi = next((i for i, r in enumerate(rows) if r and r[0] == 'DATA GROUP'), None)
    if hi is None:
        continue
    head = [s(h) or '' for h in rows[hi]]
    col = lambda key: next((i for i, h in enumerate(head) if h.upper().startswith(key)), None)
    c = {k: col(k) for k in ['DATA GROUP', 'PARAMETER NAME', 'TYPE', 'SIZE', 'DESCRIPTION', 'REQUIRED', 'CONSTRAINT',
                             'FORMAT', 'STANDARD', 'DEFAULT', 'VALID VALUES', 'SOURCE FORM SECTION',
                             'SOURCE FORM FIELD', 'API JSON TYPE', 'JSON PATH']}
    group, fields = None, []
    for r in rows[hi + 1:]:
        g = lambda k: s(r[c[k]]) if c[k] is not None and c[k] < len(r) else None
        if g('DATA GROUP'):
            group = g('DATA GROUP')
        param = g('PARAMETER NAME')
        if not param or not g('TYPE') or not g('JSON PATH'):
            continue
        size = g('SIZE') or ''
        m = re.match(r'(\d+)\s*(BYTE|CHAR)?', size)
        vv = g('VALID VALUES') or ''
        lib = re.search(r'Library Reference:\s*([^;\n]+)', vv)
        fields.append({
            'group': group, 'param': param, 'dbType': g('TYPE'),
            'size': int(m.group(1)) if m else None, 'sizeUnit': (m.group(2) if m else None),
            'description': g('DESCRIPTION'), 'required': g('REQUIRED'), 'constraint': g('CONSTRAINT'),
            'format': g('FORMAT'), 'standard': g('STANDARD'), 'default': g('DEFAULT'),
            'validValues': vv or None, 'library': lib.group(1).split('.')[0].strip() if lib else None,
            'libraryNote': lib.group(1).partition('.')[2].strip() or None if lib else None,
            'formSection': g('SOURCE FORM SECTION'), 'formField': g('SOURCE FORM FIELD'),
            'jsonType': g('API JSON TYPE'), 'jsonPath': g('JSON PATH'),
        })
    forms[name] = fields

wb = openpyxl.load_workbook(lib_path, read_only=True, data_only=True)
libs = {}
for name in wb.sheetnames:
    if name in ('Library Index', 'Revision History'):
        continue
    rows = list(wb[name].iter_rows(values_only=True))
    hi = next((i for i, r in enumerate(rows) if r and (s(r[0]) or '').startswith('LIBRARY CODE')), None)
    if hi is None:
        continue
    meta = ' '.join(s(r[0]) or '' for r in rows[:hi])
    codes = []
    for r in rows[hi + 1:]:
        if not r or not s(r[0]):
            break  # the code table ends at the first blank row (API-only values follow)
        codes.append({'code': s(r[0]), 'desc': s(r[1]), 'active': s(r[2]) == '1', 'remarks': s(r[5]) if len(r) > 5 else None})
    sel = re.search(r'Selection:\s*([^|]+)', meta)
    fmt = re.search(r'Code format:\s*([^|]+)', meta)
    libs[name] = {'selection': sel.group(1).strip() if sel else None,
                  'codeFormat': fmt.group(1).strip() if fmt else None, 'codes': codes}

out.mkdir(parents=True, exist_ok=True)
(out / 'dictionary.json').write_text(json.dumps(forms, indent=1, ensure_ascii=False))
(out / 'library.json').write_text(json.dumps(libs, indent=1, ensure_ascii=False))
print({k: len(v) for k, v in forms.items()}, len(libs), 'libraries')
