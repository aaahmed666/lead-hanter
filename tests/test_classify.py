"""نوع الخدمة والجامعة والتخصص والبلد، من منشورات حقيقية."""
import re
from collections import Counter

import pytest

from src.config import ROOT
from src.models import Lead
from src.scoring import evaluate

IMAM = "جامعة الإمام محمد بن سعود الإسلامية"


def classify(config, text, url="u"):
    return evaluate(Lead("telegram", text, url), config)


@pytest.mark.parametrize("text, service", [
    ("ابي حد يسويلي مشروع تخرج", "project"),
    ("ابي فكرة مشروع تخرج", "idea"),
    ("احتاج مشاركين لتعبئة استبيان رسالة الماجستير", "respondents"),
    ("عندي مشروع تخرج ماجستير واحتاج احد يحكم مشروعي", "thesis"),
    ("ابي احد يحلل لي استبيان مشروع التخرج SPSS", "survey"),
    ("خلصنا مشروع التخرج", None)])
def test_service(config, text, service):
    assert classify(config, text).service == service


@pytest.mark.parametrize("text, url, university", [
    ("نحن طالبات تقنية المعلومات بجامعة الإمام", "u", IMAM),
    ("طالب في جامعة تبوك واحتاج طلاب من جامعة الملك سعود", "u", "جامعة تبوك"),
    ("#جامعة_ام_القرى ابي احد يساعدني", "u", "جامعة أم القرى"),
    ("جامعة الملك سعود بن عبدالعزيز للعلوم الصحية", "u", "جامعة الملك سعود بن عبدالعزيز للعلوم الصحية"),
    ("ابي احد يساعدني", "https://t.me/CCISimamu/12", IMAM),
    ("ابي احد يساعدني", "https://example.com/CCISimamu/12", None),
    ("ابي احد يساعدني", "u", None)])
def test_university(config, text, url, university):
    assert classify(config, text, url).university == university


@pytest.mark.parametrize("text, specialty", [
    ("مشروع تخرج نظم معلومات", "is"), ("هندسة برمجيات", "cs"), ("هندسة مدنية", "engineering"),
    ("طالبات العلاج الطبيعي", "health"), ("كل الطلاب", None)])
def test_specialty(config, text, specialty):
    assert classify(config, text).specialty == specialty


@pytest.mark.parametrize("text, country", [
    ("ابغى احد يساعدني في مشروع التخرج", "sa"), ("عايز حد يساعدني في مشروع التخرج بتاعي", "eg"),
    ("نبي حد يساعدني في مشروع التخرج متاعي", "ly"), ("مشروع تخرج", None), ("شو اعمل مشروع تخرج", "other"),
    ("نبي احد يساعدنا وش نسوي", "sa"), ("محتاجين حد يساعدنا ف مشروع التخرج", "eg"),
    ("محتاج حد يساعدني في جامعة جدة", "sa")])
def test_country(config, text, country):
    assert classify(config, text).country == country


def test_every_alias_and_group_names_a_known_university(config):
    known = set(config["universities"])
    assert set(config["university_aliases"]) <= known
    assert set(config["group_universities"].values()) <= known


def test_config_has_no_repeated_keys():
    """PyYAML يقبل المفتاح المكرر بصمت، ولوحة التحكم ترفض الملف كله."""
    keys = re.findall(r"^(\w+):", (ROOT / "config.yaml").read_text(encoding="utf-8"), re.MULTILINE)
    assert [key for key, count in Counter(keys).items() if count > 1] == []
