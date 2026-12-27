import main


def test_hindi_fire_with_trapped_people_is_critical():
    text = "मेरे घर में आग लगी है और लोग फंसे हैं"

    category = main.detect_category(text)

    assert category == "DISASTER_RELIEF"
    assert main.detect_severity(text, category) == "CRITICAL"


def test_hinglish_fire_is_disaster_and_critical():
    text = "Market mein aag lagi hai, log bahar nahi nikal paa rahe"

    category = main.detect_category(text)

    assert category == "DISASTER_RELIEF"
    assert main.detect_severity(text, category) == "CRITICAL"


def test_hindi_bleeding_is_critical_even_without_english_words():
    text = "एक आदमी को बहुत खून बह रहा है, जल्दी बचाओ"

    category = main.detect_category(text)

    assert main.detect_severity(text, category) == "CRITICAL"


def test_fire_inside_fired_is_not_a_disaster():
    text = "I was fired from my job last week and need some guidance"

    assert main.detect_category(text) == "GENERAL_SUPPORT"


def test_road_inside_broad_is_not_civic():
    text = "The broad avenue near the school needs attention"

    assert main.detect_category(text) == "GENERAL_SUPPORT"


def test_hindi_word_containing_a_keyword_is_not_a_disaster():
    # "आगे" (ahead) contains "आग" (fire) as a prefix; it must not match.
    text = "गाड़ी आगे चलो, वहाँ कोई समस्या नहीं है"

    assert main.detect_category(text) == "GENERAL_SUPPORT"


def test_keyword_match_respects_word_boundaries_in_english_and_hindi():
    assert main.contains_keyword("a fire broke out", "fire")
    assert main.contains_keyword("बाढ़ आ गई", "बाढ़")
    assert not main.contains_keyword("fired", "fire")
    assert not main.contains_keyword("आगे", "आग")
