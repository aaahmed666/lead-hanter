import pytest

from src.db import LeadStore
from src.models import Lead
from src.posts import post_key, published_at


# التواريخ مأخوذة من نص المنشورات نفسها كما عرضها محرك البحث
@pytest.mark.parametrize("platform, url, day", [
    ("instagram", "https://www.instagram.com/p/DUa697mjdZ4/", "2026-02-06"),
    ("instagram", "https://www.instagram.com/reel/DfzXaZYtoZC/", "2026-11-16"),
    ("instagram", "https://www.instagram.com/p/DONnVqOjdMQ", "2025-09-05"),
    ("tiktok", "https://www.tiktok.com/@a/video/7702126656953077012", "2026-10-29")])
def test_date_comes_from_the_link(platform, url, day):
    assert published_at(platform, url).date().isoformat() == day


@pytest.mark.parametrize("platform, url", [
    ("instagram", "https://www.instagram.com/club/"), ("tiktok", "https://www.tiktok.com/@a"),
    ("facebook", "https://facebook.com/a/posts/7702126656953077012")])
def test_no_date_is_guessed(platform, url):
    assert published_at(platform, url) is None


def test_same_post_with_another_snippet_is_saved_once(tmp_path):
    store = LeadStore(tmp_path / "a.db", tmp_path / "a.csv")
    first = Lead("x", "محتاج فكرة", "https://x.com/a/status/2112259591077814437")
    again = Lead("x", "محتاج فكرة مشروع", "https://x.com/i/status/2112259591077814437?s=20")
    assert store.save_new([first]) == [first]
    assert store.save_new([again]) == []
    assert len(store.save_new([Lead("facebook", "ا", "https://facebook.com/p/1"),
                               Lead("facebook", "ب", "https://www.facebook.com/p/1/?x=1")])) == 1
    store.close()


def test_youtube_comments_share_a_video_link():
    assert post_key("youtube", "https://www.youtube.com/watch?v=1") is None
    assert post_key("youtube", "https://www.youtube.com/watch?v=1&lc=Ug.1") == "youtube:Ug.1"


@pytest.mark.parametrize("platform, one, two", [
    ("telegram", "https://t.me/s/ksu/5", "https://t.me/ksu/5"),
    ("instagram", "https://www.instagram.com/p/DUa697mjdZ4/", "https://www.instagram.com/club/reel/DUa697mjdZ4")])
def test_two_links_to_one_post(platform, one, two):
    assert post_key(platform, one) == post_key(platform, two)
