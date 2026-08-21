# -*- coding: utf-8 -*-
"""
题库.docx -> data/questions.json 的可重复执行解析脚本。

用法：
    python scripts/parse_question_bank.py            # 解析 题库.docx 并校验输出
    python scripts/parse_question_bank.py --check    # 仅对 data/questions.json 重新校验

原则：
    - 题目、选项、答案、解析一律保留原文，不做任何改写；
    - 发现疑似异常只写入校验报告（data/parse_report.json），不修改数据。
"""
import json
import re
import sys
import zipfile
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

from docx import Document
from lxml import etree

ROOT = Path(__file__).resolve().parent.parent
DOCX = ROOT / "题库.docx"
OUT_JSON = ROOT / "data" / "questions.json"
OUT_REPORT = ROOT / "data" / "parse_report.json"

W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"

SECTION_HEADERS = {"单选题", "多选题", "判断题"}
ANCHOR_NUMID = {"1": "single", "790": "multi", "1009": "judge"}
OPT_RE = re.compile(r"^\s*([A-H])\s*[.．、\)）:：]\s*(.*)$")
CIRCLE_RE = re.compile(r"^[①-⑳]")
ANSWER_RE = re.compile(r"^答案\s*[：:]\s*(.*)$")
EXPL_RE = re.compile(r"^解析\s*[：:]\s*(.*)$")


# ---------------------------------------------------------------- numbering
def load_numbering(docx_path: Path) -> dict:
    """numId -> numFmt 映射（python-docx 不提供编号信息，直接从 XML 读取）。"""
    with zipfile.ZipFile(docx_path) as z:
        names = [n for n in z.namelist() if n.endswith("numbering.xml")]
        if not names:
            return {}
        root = etree.fromstring(z.read(names[0]))
    num2abs, abs2fmt = {}, {}
    for ab in root.findall(f"{W}abstractNum"):
        abs2fmt[ab.get(f"{W}abstractNumId")] = ab.find(f"{W}lvl/{W}numFmt").get(f"{W}val")
    for num in root.findall(f"{W}num"):
        aref = num.find(f"{W}abstractNumId")
        if aref is not None:
            num2abs[num.get(f"{W}numId")] = aref.get(f"{W}val")
    return {nid: abs2fmt.get(aref, "?") for nid, aref in num2abs.items()}


def para_numid(p) -> str | None:
    pPr = p._p.pPr
    if pPr is None:
        return None
    numPr = pPr.find(f"{W}numPr")
    if numPr is None:
        return None
    numId = numPr.find(f"{W}numId")
    return numId.get(f"{W}val") if numId is not None else None


# ---------------------------------------------------------------- exam table
def extract_exam(doc: Document) -> dict:
    """从文档唯一表格提取理论考核方案。"""
    rules, note = {}, ""
    type_of = {"判断题": "judge", "单选题": "single", "多选题": "multi"}
    for row in doc.tables[0].rows:
        cells = [c.text.strip() for c in row.cells]
        first = cells[0]
        if first in type_of:
            m = re.search(r"(\d+)\s*题", cells[1])
            s = re.search(r"([\d.]+)\s*分", cells[2])
            rules[type_of[first]] = {
                "count": int(m.group(1)) if m else 0,
                "score": float(s.group(1)) if s else 0,
            }
        elif first == "说明":
            note = cells[1]
    return {
        "judge": rules.get("judge", {}),
        "single": rules.get("single", {}),
        "multi": rules.get("multi", {}),
        "total": sum(r["count"] for r in rules.values()),
        "totalScore": round(sum(r["count"] * r["score"] for r in rules.values()), 2),
        "durationMinutes": 60,  # Word 未写明时长，按需求方给定规则 60 分钟
        "durationNote": "题库 Word 中未写明考试时长，60 分钟按需求方提供的考试规则设定",
        "note": note,
    }


# ---------------------------------------------------------------- parser
def parse_doc() -> tuple[list[dict], list[dict]]:
    """返回 (questions, anomalies)。"""
    doc = Document(str(DOCX))
    num2fmt = load_numbering(DOCX)
    paras = doc.paragraphs
    anomalies: list[dict] = []

    # 章节边界：独立段落恰好为章节名
    section_idx = {}
    for i, p in enumerate(paras):
        t = p.text.strip()
        if t in SECTION_HEADERS and para_numid(p) is None and t not in section_idx:
            section_idx[t] = i

    def section_of(i: int) -> str | None:
        if i >= section_idx.get("判断题", 10**9):
            return "判断题"
        if i >= section_idx.get("多选题", 10**9):
            return "多选题"
        if i >= section_idx.get("单选题", -1):
            return "单选题"
        return None

    # 文档锚点（题目起始）
    anchor_types = {}
    for i, p in enumerate(paras):
        nid = para_numid(p)
        if nid in ANCHOR_NUMID:
            anchor_types[i] = ANCHOR_NUMID[nid]
    anchor_idxs = sorted(anchor_types)

    counter = {"single": 0, "multi": 0, "judge": 0}
    questions: list[dict] = []
    question_texts: dict[str, list[int]] = {}

    for ai, idx in enumerate(anchor_idxs):
        qtype = anchor_types[idx]
        counter[qtype] += 1
        number = counter[qtype]
        block_end = anchor_idxs[ai + 1] if ai + 1 < len(anchor_idxs) else len(paras)
        block = paras[idx:block_end]
        qtext = block[0].text.strip()

        aux: list[str] = []
        options: list[dict] = []
        answer_raw = None
        expl_parts: list[str] = []
        state = "options"  # options -> answered -> explanation
        sec = section_of(idx)
        expected_type = {"单选题": "single", "多选题": "multi", "判断题": "judge"}.get(sec)
        if expected_type and expected_type != qtype:
            anomalies.append({
                "kind": "section-numid-mismatch", "paragraph": idx,
                "detail": f"章节={sec} 但编号类型={qtype}", "question": qtext[:60],
            })

        for pi, p in enumerate(block[1:], start=idx + 1):
            text = p.text.strip()
            nid = para_numid(p)
            fmt = num2fmt.get(nid, "") if nid else ""
            if not text:
                continue
            m_ans = ANSWER_RE.match(text)
            m_expl = EXPL_RE.match(text)
            m_opt = OPT_RE.match(text)
            if state == "explanation":
                if m_ans or m_opt or (nid and fmt not in ("upperLetter",)):
                    anomalies.append({
                        "kind": "content-after-explanation", "paragraph": pi,
                        "detail": f"解析后出现其他内容: {text[:40]}", "question": qtext[:60],
                    })
                else:
                    expl_parts.append(text)
                continue
            if m_ans:
                answer_raw = m_ans.group(1).strip()
                state = "explanation"
                continue
            if m_expl:
                expl_parts.append(m_expl.group(1).strip())
                state = "explanation"
                continue
            if m_opt and nid is None:
                letter, body = m_opt.group(1), m_opt.group(2).strip()
                options.append({"key": letter, "text": body, "para": pi})
                continue
            if nid is not None:
                if fmt == "decimalEnclosedCircleChinese":
                    aux.append(text)
                else:
                    options.append({"key": None, "text": text, "para": pi})
                    if fmt != "upperLetter":
                        anomalies.append({
                            "kind": "odd-option-numbering", "paragraph": pi,
                            "detail": f"选项编号格式={fmt}(numId={nid}) 文本={text[:40]}",
                            "question": qtext[:60],
                        })
                continue
            if CIRCLE_RE.match(text):
                aux.append(text)
                continue
            # 多行选项：一个段落内以软换行分隔的 A.xxx / B.xxx / C.xxx
            if nid is None and state == "options":
                lines = [ln.strip() for ln in text.split("\n") if ln.strip()]
                matched = [ln for ln in lines if OPT_RE.match(ln)]
                if len(lines) >= 2 and len(matched) >= 2:
                    for ln in lines:
                        m2 = OPT_RE.match(ln)
                        if m2:
                            options.append({
                                "key": m2.group(1), "text": m2.group(2).strip(), "para": pi,
                            })
                        else:
                            anomalies.append({
                                "kind": "unmatched-line-in-multiline-options",
                                "paragraph": pi,
                                "detail": f"多行选项中未匹配行: {ln[:40]}",
                                "question": qtext[:60],
                            })
                    continue
            # 其余纯文本：若尚未进入答案/解析，视为异常段落
            anomalies.append({
                "kind": "unclassified-paragraph", "paragraph": pi,
                "detail": f"未分类段落: {text[:60]}", "question": qtext[:60],
            })

        # ---- 组合题：①-④ 材料 + A-D 选项（材料并入题干，选项取标准项）----
        if aux and options:
            qtext = qtext + "\n" + "\n".join(aux)

        # ---- 选项字母校验（编号选项按位置赋 A/B/C/D）----
        for pos, opt in enumerate(options):
            expect = chr(ord("A") + pos)
            if opt["key"] is None:
                opt["key"] = expect
            elif opt["key"] != expect:
                anomalies.append({
                    "kind": "option-letter-mismatch", "paragraph": opt["para"],
                    "detail": f"选项字母 {opt['key']} 与位置 {expect} 不符: {opt['text'][:40]}",
                    "question": qtext[:60],
                })

        # ---- 答案规范化 ----
        answer: list[str]
        if qtype == "judge":
            if answer_raw in ("正确", "错误"):
                answer = [answer_raw]
            else:
                answer = []
                anomalies.append({
                    "kind": "bad-judge-answer", "paragraph": idx,
                    "detail": f"判断答案异常: {answer_raw!r}", "question": qtext[:60],
                })
        else:
            letters = re.sub(r"[^A-Ha-h]", "", answer_raw or "").upper()
            if letters:
                answer = sorted(set(letters))
            else:
                answer = []
                anomalies.append({
                    "kind": "missing-answer", "paragraph": idx,
                    "detail": f"答案缺失或非法: {answer_raw!r}", "question": qtext[:60],
                })
            if set(answer) - {o["key"] for o in options}:
                anomalies.append({
                    "kind": "answer-out-of-options", "paragraph": idx,
                    "detail": f"答案 {''.join(answer)} 超出选项 {[o['key'] for o in options]}",
                    "question": qtext[:60],
                })

        explanation = "\n".join(expl_parts).strip()
        q = {
            "id": len(questions) + 1,
            "number": number,
            "type": qtype,
            "question": qtext,
            "options": [{"key": o["key"], "text": o["text"]} for o in options],
            "answer": answer,
            "explanation": explanation,
            "score": {"single": 0.6, "multi": 1.0, "judge": 0.5}[qtype],
        }
        qn = re.sub(r"\s+", "", qtext)
        question_texts.setdefault(qn, []).append(q["id"])
        questions.append(q)

    # 重复题干检测
    for qn, ids in question_texts.items():
        if len(ids) > 1:
            anomalies.append({
                "kind": "duplicate-question-text", "paragraph": -1,
                "detail": f"题干重复, ids={ids}", "question": qn[:60],
            })
    return questions, anomalies


# ---------------------------------------------------------------- validation
def validate(questions: list[dict], anomalies: list[dict], exam: dict) -> dict:
    rep = {"counts": {}, "checks": {}, "anomalies": anomalies}
    by_type = Counter(q["type"] for q in questions)
    rep["counts"] = {
        "single": by_type.get("single", 0),
        "multi": by_type.get("multi", 0),
        "judge": by_type.get("judge", 0),
        "total": len(questions),
    }
    c = rep["checks"]
    c["expected"] = (860, 240, 400, 1500)
    c["counts_ok"] = (
        rep["counts"]["single"] == 860
        and rep["counts"]["multi"] == 240
        and rep["counts"]["judge"] == 400
        and rep["counts"]["total"] == 1500
    )
    ids = [q["id"] for q in questions]
    c["dup_ids"] = len(ids) - len(set(ids))
    nums = {}
    for q in questions:
        nums.setdefault(q["type"], []).append(q["number"])
    c["dup_numbers"] = sum(
        len(v) - len(set(v)) for v in nums.values()
    )
    c["missing_numbers"] = {}
    for t, expect in (("single", 860), ("multi", 240), ("judge", 400)):
        have = set(nums.get(t, []))
        missing = sorted(set(range(1, expect + 1)) - have)
        c["missing_numbers"][t] = len(missing)
    c["empty_question"] = sum(1 for q in questions if not q["question"].strip())
    c["empty_option_text"] = sum(
        1 for q in questions for o in q["options"] if not o["text"].strip()
    )
    c["bad_option_count"] = [
        (q["id"], q["number"], q["type"], len(q["options"]))
        for q in questions
        if q["type"] in ("single", "multi") and len(q["options"]) != 4
    ]
    c["judge_with_options"] = sum(1 for q in questions if q["type"] == "judge" and q["options"])
    c["missing_answer"] = sum(1 for q in questions if not q["answer"])
    c["bad_answer_format"] = [
        (q["id"], q["number"], q["answer"])
        for q in questions
        if q["type"] in ("single", "multi")
        and (not re.fullmatch(r"[A-H]+", "".join(q["answer"])) or sorted(q["answer"]) != q["answer"])
    ]
    c["bad_judge_answer"] = sum(
        1 for q in questions if q["type"] == "judge" and q["answer"] not in (["正确"], ["错误"])
    )
    c["answer_out_of_options"] = [
        (q["id"], q["number"], q["answer"], [o["key"] for o in q["options"]])
        for q in questions
        if q["type"] in ("single", "multi")
        and set(q["answer"]) - {o["key"] for o in q["options"]}
    ]
    c["multi_single_letter_answer"] = [
        (q["id"], q["number"]) for q in questions if q["type"] == "multi" and len(q["answer"]) < 2
    ]
    c["missing_explanation"] = sum(1 for q in questions if not q["explanation"].strip())
    c["short_options"] = [
        (q["id"], q["number"], o["key"], o["text"])
        for q in questions for o in q["options"]
        if len(o["text"].strip()) < 2
    ]
    c["bad_score"] = [
        (q["id"], q["type"], q["score"])
        for q in questions
        if q["score"] != {"single": 0.6, "multi": 1.0, "judge": 0.5}[q["type"]]
    ]
    c["hard_ok"] = (
        c["counts_ok"]
        and c["dup_ids"] == 0
        and c["dup_numbers"] == 0
        and all(v == 0 for v in c["missing_numbers"].values())
        and c["empty_question"] == 0
        and c["missing_answer"] == 0
        and not c["bad_answer_format"]
        and c["bad_judge_answer"] == 0
        and not c["answer_out_of_options"]
        and c["missing_explanation"] == 0
        and not c["bad_score"]
    )
    rep["hard_ok"] = c["hard_ok"]
    return rep


# ---------------------------------------------------------------- report
def print_report(rep: dict) -> None:
    c, cnt = rep["checks"], rep["counts"]
    exp = c["expected"]
    ok = "PASS" if rep["hard_ok"] else "FAIL"
    print("题库解析校验")
    print("----------------")
    print(f"单选：{cnt['single']}  （期望 {exp[0]}）")
    print(f"多选：{cnt['multi']}  （期望 {exp[1]}）")
    print(f"判断：{cnt['judge']}  （期望 {exp[2]}）")
    print(f"总计：{cnt['total']}  （期望 {exp[3]}）")
    print("----------------")
    print(f"题干缺失：{c['empty_question']}")
    print(f"答案缺失：{c['missing_answer']}")
    print(f"非法答案：{len(c['bad_answer_format']) + c['bad_judge_answer']}")
    print(f"答案超出选项：{len(c['answer_out_of_options'])}")
    print(f"重复题号：{c['dup_numbers']}")
    print(f"缺失题号：{sum(c['missing_numbers'].values())}")
    print(f"异常选项数：{len(c['bad_option_count'])}")
    print(f"判断带选项：{c['judge_with_options']}")
    print(f"多选单选答案(仅1项)：{len(c['multi_single_letter_answer'])}")
    print(f"解析缺失：{c['missing_explanation']}")
    print(f"过短选项：{len(c['short_options'])}")
    print("----------------")
    print(f"异常记录：{len(rep['anomalies'])} 条（详见 data/parse_report.json）")
    print(ok)


def main() -> None:
    if "--check" in sys.argv:
        raw = json.loads(OUT_JSON.read_text(encoding="utf-8"))
        questions, exam, anomalies = raw["questions"], raw["exam"], []
        rep = validate(questions, anomalies, exam)
        print_report(rep)
        OUT_REPORT.write_text(
            json.dumps(rep, ensure_ascii=False, indent=2), encoding="utf-8"
        )
        sys.exit(0 if rep["hard_ok"] else 1)

    questions, anomalies = parse_doc()
    exam = extract_exam(Document(str(DOCX)))
    rep = validate(questions, anomalies, exam)
    print_report(rep)

    payload = {
        "meta": {
            "title": "江西省“天工杯”产业工人队伍建设改革技能竞赛题库",
            "sourceFile": DOCX.name,
            "generatedAt": datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds"),
            "total": len(questions),
            "counts": rep["counts"],
        },
        "exam": exam,
        "questions": questions,
    }
    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.write_text(
        json.dumps(payload, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    OUT_REPORT.write_text(json.dumps(rep, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\n已生成 {OUT_JSON.relative_to(ROOT)} （{OUT_JSON.stat().st_size/1024/1024:.2f} MB）")
    print(f"校验报告 {OUT_REPORT.relative_to(ROOT)}")
    sys.exit(0 if rep["hard_ok"] else 1)


if __name__ == "__main__":
    main()
