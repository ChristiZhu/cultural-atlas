"""Offline, one private job per process. Input and output via pipes only."""
import json
import re
import sys
from pathlib import Path

base = Path(sys.argv[1])
sys.path.insert(0, str(base / "packages"))
import ctranslate2
import sentencepiece

model = base / "translate-zh_en-1_9"
tokens = sentencepiece.SentencePieceProcessor(model_file=str(model / "sentencepiece.model"))
engine = ctranslate2.Translator(str(model / "model"), device="cpu", intra_threads=3)
han = re.compile(r"[\u3400-\u9fff\uf900-\ufaff\U00020000-\U000323af]")
latin = re.compile(r"[A-Za-z][A-Za-z.'’&-]*(?: +[A-Za-z][A-Za-z.'’&-]*)*")
glossary = {
    "烧卖": "Siu Mai", "燒賣": "Siu Mai", "虾饺": "Har Gow", "蝦餃": "Har Gow",
    "早茶": "morning tea", "饮茶": "yum cha", "肠粉": "Cheung Fun", "广彩": "Guangcai porcelain",
    "盖碗茶": "Gaiwan tea", "盖碗": "Gaiwan", "生煎包": "Sheng Jian Bao", "小笼包": "Xiao Long Bao",
    "红塑料凳子": "red plastic stool", "红塑料凳": "red plastic stool", "竹椅": "bamboo chair",
    "竹篮": "bamboo basket", "蒸笼": "bamboo steamer", "兔儿爷": "Beijing Rabbit God",
    "广州塔": "Canton Tower", "五羊雕像": "Five Rams Sculpture", "天坛": "Temple of Heaven",
    "故宫": "Forbidden City", "豫园": "Yuyuan Garden", "东方明珠": "Oriental Pearl Tower",
    "北京": "Beijing", "广州": "Guangzhou", "上海": "Shanghai", "太原": "Taiyuan", "德宏": "Dehong",
}
terms = re.compile("|".join(sorted(glossary, key=len, reverse=True)))

def chunks(line):
    # Keep sentences together where possible. Never truncate a long submission.
    while len(tokens.encode(line)) > 180:
        cut = min(len(line)-1, 175)
        while len(tokens.encode(line[:cut])) > 180:
            cut = cut * 3 // 4
        boundary = max(line.rfind(c, cut//2, cut) for c in "，,、；; ")
        cut = boundary + 1 if boundary >= 0 else cut
        yield line[:cut]
        line = line[cut:]
    if line:
        yield line

def translate(text):
    if not han.search(text):
        return text
    pieces = []
    for line in re.split(r"(\n+)", text):
        if not line:
            continue
        if line.startswith("\n"):
            pieces.append(line)
            continue
        for sentence in re.split(r"(?<=[。！？；!?])|(?<=\.)\s+", line):
            # Keep complete English clauses verbatim in bilingual stories.
            for part in re.split(r"(?<=，)(?=\s*[A-Za-z][^，。]*\s+[a-zA-Z]+\s+[a-zA-Z]+)|(?<=,)(?=\s*[\u3400-\u9fff])", sentence):
                if not part.strip():
                    continue
                text_part = terms.sub(lambda m: " "+glossary[m.group()]+" ",part).strip()
                text_part = re.sub(r" +", " ", text_part)
                if not han.search(text_part):
                    text_part = re.sub(r" +(?=[,，。！？.!?])", "", text_part)
                pieces.extend(chunks(text_part))
    work = list(dict.fromkeys(p for p in pieces if han.search(p)))
    # In English sentences with a short Chinese noun phrase, translate just
    # that phrase. This keeps the contributor's complete English clauses intact.
    inserts = {}
    for part in list(work):
        if len(re.findall(r"[A-Za-z]+", part)) < 4:
            continue
        spans = re.findall(r"[\u3400-\u9fff]+", part)
        if spans and all(len(span) <= 8 for span in spans) and re.match("[A-Za-z]", part):
            inserts[part] = spans
            work.remove(part)
            work.extend(spans)
    work = list(dict.fromkeys(work))
    results = engine.translate_batch([tokens.encode(p, out_type=str) for p in work], beam_size=5, num_hypotheses=5,
                                     length_penalty=1.15, max_batch_size=8, max_decoding_length=360)
    translated = {}
    for source, response in zip(work, results):
        # Reject candidates that silently dropped an embedded name.
        phrases = [m.strip(" .'").casefold() for m in latin.findall(source)]
        for hypothesis in response.hypotheses:
            value = "".join(hypothesis).replace("▁"," ").strip()
            if (value and not han.search(value) and latin.search(value)
                    and all(phrase in value.casefold() for phrase in phrases)):
                translated[source] = value
                break
        else:
            raise ValueError("Incomplete translation")
    for source, spans in inserts.items():
        value = source
        for span in spans:
            value = value.replace(span, " " + translated[span].rstrip(".") + " ")
        translated[source] = re.sub(r" +(?=[,.!?])", "", re.sub(" +", " ", value)).strip()
    output = ""
    for part in pieces:
        if part.startswith("\n"):
            output += part
        else:
            value = translated.get(part, part).translate(str.maketrans("，。！？；：",",.!?;:"))
            output += (" " if output and not output.endswith("\n") else "") + value
    return output.strip()

job = json.load(sys.stdin)
answer = {}
for key in ("name", "story"):
    if key in job:
        try:
            answer[key] = translate(job[key])
            if key == "name":
                answer[key] = answer[key].rstrip(".")
        except ValueError:
            answer[key] = ""
json.dump(answer, sys.stdout)
