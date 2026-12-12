#!/usr/bin/env python3
"""Kiểm tra cấu trúc JSON ngoại tuyến. Không tải dữ liệu lên mạng."""
import json, sys
from collections import Counter
from pathlib import Path
if len(sys.argv) != 2:
    print("Cách dùng: python kiem_tra_sao_luu.py /duong-dan/backup.json")
    sys.exit(2)
p=Path(sys.argv[1])
try:
    data=json.loads(p.read_text(encoding="utf-8-sig"))
except Exception as e:
    print("KHÔNG ĐỌC ĐƯỢC JSON:", type(e).__name__)
    sys.exit(1)
core=data.get("coreState", {})
classes=core.get("classes", [])
teachers=core.get("teachers", [])
if not isinstance(classes,list) or not isinstance(teachers,list):
    print("LỖI: classes/teachers phải là danh sách")
    sys.exit(1)
ids=[c.get("id") for c in classes]
dup_classes=[x for x,n in Counter(ids).items() if x is not None and n>1]
dup_students=[]
students=0
for c in classes:
    ss=c.get("students", [])
    if not isinstance(ss,list):
        print("LỖI: danh sách học sinh không hợp lệ")
        sys.exit(1)
    students += len(ss)
    if any(v>1 for v in Counter(s.get("id") for s in ss).values()):
        dup_students.append(c.get("id"))
plain=sum(bool(t.get("password")) and (len(str(t.get("password")))!=64 or any(ch not in "0123456789abcdefABCDEF" for ch in str(t.get("password")))) for t in teachers)
print("JSON hợp lệ: CÓ")
print("Trung tâm:",len(core.get("centers",[])))
print("Lớp:",len(classes))
print("Học sinh:",students)
print("Tài khoản giáo viên:",len(teachers))
print("Mã lớp bị trùng:",len(dup_classes))
print("Lớp có mã học sinh trùng:",len(dup_students))
print("Tài khoản có mật khẩu không ở định dạng SHA-256:",plain)
print("LƯU Ý: Đây chỉ là kiểm tra định dạng; không chứng minh bản sao lưu đầy đủ dữ liệu tích điểm trên Firestore.")
