

def test_a_garden_and_a_driveway_are_not_the_same_ground():
    """Beide sind draußen, und trotzdem ist das eine Rasen und das andere
    gepflastert. In einer Zeichnung ist genau das der Unterschied, an dem
    man die Stelle wiedererkennt -- und keine neue Raumart, denn der
    Katalog der Arten gilt für jeden Provider.
    """
    from custom_components.spatial_hub.discovery import area_surface

    assert area_surface("Garten") == "lawn"
    assert area_surface("Vorgarten") == "lawn"
    assert area_surface("Einfahrt") == "paved"
    assert area_surface("Carport") == "paved"
    assert area_surface("Terrasse") == "paved"
    assert area_surface("Pool") == "water"
    # Ohne Treffer Rasen: ein Außenbereich, über den niemand etwas gesagt
    # hat, ist in einem Wohnhaus eher Wiese als Beton.
    assert area_surface("Hinter dem Haus") == "lawn"
    # Und der Umlaut zählt wie sein Grundbuchstabe, wie überall sonst auch.
    assert area_surface("Hof") == "paved"
