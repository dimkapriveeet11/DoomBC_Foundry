// DoomBC Core, pp. 44–48. The final row of each location covers severity 10+.
// Notes cover consequences requiring adjudication. Direct status and Fatigue instructions are data.
const status = (id, rounds) => ({ id, ...(rounds != null && { rounds }) });
const stun = rounds => status("stun", rounds);
const blind = rounds => status("blind", rounds);
const prone = status("prone");
const bleeding = status("bleeding");
const fatigue = amount => ({ fatigue: amount });

function row(en, ru, ...automatic) {
  return { en, ru, automatic };
}

const impact = {
  head: [
    row("T+0 or 1 Fatigue.", "Тест T+0, при провале 1 Усталость."),
    row("−10 to P and I tests for 1d5 rounds.", "−10 к тестам P и I на 1d5 Раундов."),
    row("T+0 or Stunned for 1 round.", "Тест T+0, при провале Оглушение на 1 Раунд.", blind(1)),
    row("T+0 or Stunned for 1 round and knocked prone.", "Тест T+0, при провале Оглушение на 1 Раунд и падение."),
    row("Reel back 1d5 m. T+0 or 1 permanent I damage.", "Отступить на 1d5 м. Тест T+0, при провале 1 постоянного урона в I.", stun(1)),
    row("Knocked back 1d5 m. A+0 or fall prone.", "Отбросить на 1d5 м. Тест A+0, при провале падение.", stun("1d5")),
    row("Halve SPD, rounding down, for 1d10 hours.", "SPD вдвое меньше с округлением вниз на 1d10 часов.", stun("1d10")),
    row("The target dies.", "Цель погибает."),
    row("The target dies. Everyone within 4 m tests A+0. Failure gives −10 WS and BS for 1 round.", "Цель погибает. Все в радиусе 4 м проходят тест A+0. При провале −10 к WS и BS на 1 Раунд."),
    row("The target dies. Everyone within 4 m tests A+0 or suffers −10 WS and BS for 1 round. The strike can hit another target in the weapon’s path and range.", "Цель погибает. Все в радиусе 4 м проходят A+0. При провале −10 к WS и BS на 1 Раунд. Удар может поразить следующую цель на траектории и в пределах досягаемости оружия.")
  ],
  torso: [
    row("Only one Half Action on the target’s next turn.", "Только одно Полудействие в следующий Ход цели."),
    row("", "", fatigue(1), prone),
    row("", "", fatigue(2), stun(1), prone),
    row("1d10 T damage. A+0 or fall prone.", "1d10 урона в T. Тест A+0, при провале падение."),
    row("", "", fatigue("1d5"), stun(2)),
    row("Knocked back 1d5 m, stopping at obstacles.", "Отбросить на 1d5 м до первого препятствия.", fatigue("1d5"), stun(2), prone),
    row("Break 1d5 ribs. The target can wait for medical aid or act and risk death at the end of each such turn (1–2 on d10).", "Сломано 1d5 рёбер. Цель может ждать медицинской помощи или действовать с риском смерти в конце такого Хода (1–2 на d10)."),
    row("2d10 T damage.", "2d10 урона в T.", bleeding, prone),
    row("The target dies.", "Цель погибает."),
    row("The target dies and is thrown 1d10 m away from the attacker. Anyone of its Size or smaller in the path tests A+0 or falls prone.", "Цель погибает. Тело отброшено на 1d10 м от атакующего. Персонажи такого же или меньшего Размера на пути проходят A+0 или падают.")
  ],
  arm: [
    row("Drop everything held in the struck hand.", "Выронить всё из поражённой руки."),
    row("", "", fatigue(1)),
    row("Drop everything held in the struck hand. T+0 or 1d10 damage to WS and BS.", "Выронить всё из поражённой руки. Тест T+0, при провале 1d10 урона в WS и BS."),
    row("Drop everything held in the struck hand.", "Выронить всё из поражённой руки.", stun(1)),
    row("The struck arm is unusable until treated.", "Поражённая рука бесполезна до лечения.", fatigue(2)),
    row("Break 1d5 fingers. T+0 or lose the hand.", "Сломано 1d5 пальцев. Тест T+0, при провале потеря кисти.", fatigue(1)),
    row("The struck arm is unusable until treated.", "Поражённая рука бесполезна до лечения.", bleeding),
    row("Lose the arm. T+0 or die from shock.", "Потеря руки. Тест T+0, при провале смерть от шока.", stun("1d10"), fatigue("1d5"), bleeding),
    row("The target loses the arm and dies.", "Цель теряет руку и погибает."),
    row("The target loses the arm and dies. Everyone within 2 m takes 1d5 Impact damage.", "Цель теряет руку и погибает. Все в радиусе 2 м получают 1d5 ударного урона.")
  ],
  leg: [
    row("", "", fatigue(1)),
    row("Halve SPD for 1 round, rounding down. T+10 or fall prone and become Stunned for 1 round.", "SPD вдвое меньше с округлением вниз на 1 Раунд. Тест T+10, при провале падение и Оглушение на 1 Раунд."),
    row("1d10 A damage.", "1d10 урона в A.", prone),
    row("1d10 A damage.", "1d10 урона в A.", prone, stun(1)),
    row("SPD becomes 1 until the fracture is treated.", "SPD равна 1 до лечения перелома.", stun(1), prone),
    row("T+0 or lose the foot. Halve SPD, rounding down, until medical aid.", "Тест T+0, при провале потеря стопы. SPD вдвое меньше с округлением вниз до медпомощи.", stun(2)),
    row("The struck leg is unusable until treated.", "Поражённая нога бесполезна до лечения.", prone, stun(2)),
    row("Lose the leg. T+0 or die from shock.", "Потеря ноги. Тест T+0, при провале смерть от шока.", stun("1d10"), fatigue("1d5"), bleeding),
    row("The target loses the leg and dies.", "Цель теряет ногу и погибает."),
    row("The target loses the leg and dies. Conversation within 2d10 m is impossible until the end of the round.", "Цель теряет ногу и погибает. До конца Раунда невозможно разговаривать в радиусе 2d10 м от цели.")
  ]
};

const rending = {
  head: [
    row("1 Fatigue if the target has no helmet.", "1 Усталость, если на цели нет шлема."),
    row("−10 to WS and BS tests for 1d10 rounds.", "−10 к тестам WS и BS на 1d10 Раундов."),
    row("Knock off the helmet. If there is none, lose an ear, become Stunned for 1d5 rounds, and start Bleeding.", "Сбить шлем. Если шлема нет, цель теряет ухо, Оглушена на 1d5 Раундов и получает Кровотечение."),
    row("T+20 or lose an eye.", "Тест T+20, при провале потеря глаза.", fatigue("1d5"), stun(1)),
    row("Knock off the target’s helmet if worn.", "Сбить шлем, если он надет.", stun("1d5"), fatigue("1d5")),
    row("Roll d10 for the lost feature. 1–3 eye, 4–7 nose, 8–10 ear.", "Бросить d10 для потери части лица. 1–3 глаз, 4–7 нос, 8–10 ухо.", fatigue("1d5"), bleeding),
    row("Speech is impaired. The injury leaves a scar.", "Речь затруднена. Рана оставляет Шрам.", blind(), fatigue("1d10"), bleeding),
    row("The target dies.", "Цель погибает."),
    row("The target dies. Its head lands 2d10 m away.", "Цель погибает. Голова падает в 2d10 м от цели."),
    row("The target dies and its head lands 2d10 m away. Those nearby test A+0 or suffer −10 WS and BS for 1 round.", "Цель погибает. Голова падает в 2d10 м от цели. Все поблизости проходят A+0. При провале −10 к WS и BS на 1 Раунд.")
  ],
  torso: [
    row("1 Fatigue if the struck area has no armour.", "1 Усталость, если зона попадания не закрыта бронёй."),
    row("T+0 or Stunned for 1 round.", "Тест T+0, при провале Оглушение на 1 Раунд.", fatigue(1)),
    row("T+0 or start Bleeding.", "Тест T+0, при провале Кровотечение.", stun(1)),
    row("", "", stun(1), bleeding),
    row("1d10 T damage. Difficult Terrain within 1d5 m of the target.", "1d10 урона в T. Трудный ландшафт в радиусе 1d5 м от цели.", bleeding),
    row("1d10 T damage.", "1d10 урона в T.", prone, bleeding),
    row("Keep one hand on the injury or risk 1d5 unsoakable Rending damage on each turn (20%).", "Цель должна придерживать рану одной рукой или рискует получить 1d5 непоглощаемого режущего урона каждый Ход (20%).", bleeding),
    row("T+0 or die from shock. Take 2d10 T damage.", "Тест T+0, при провале смерть от шока. Цель получает 2d10 урона в T.", bleeding),
    row("The target dies.", "Цель погибает."),
    row("The target dies. Difficult Terrain within 1d5+2 m of the body.", "Цель погибает. Трудный ландшафт в радиусе 1d5+2 м от тела.")
  ],
  arm: [
    row("Drop everything held in the struck hand.", "Выронить всё из поражённой руки."),
    row("Drop everything held in the struck hand.", "Выронить всё из поражённой руки.", fatigue(1)),
    row("Drop everything held in the struck hand. T+0 or start Bleeding.", "Выронить всё из поражённой руки. Тест T+0, при провале Кровотечение."),
    row("The arm is unusable for 1d10 rounds.", "Рука бесполезна на 1d10 Раундов.", prone, fatigue(2)),
    row("Drop everything held in the struck hand. The arm is unusable until treated.", "Выронить всё из поражённой руки. Рука бесполезна до лечения.", bleeding),
    row("Lose 1d5 fingers. T+0 or lose the hand.", "Потеря 1d5 пальцев. Тест T+0, при провале потеря кисти.", stun(1)),
    row("1d10 S damage. The arm is unusable until treated.", "1d10 урона в S. Рука бесполезна до лечения.", bleeding),
    row("Lose the arm. T+0 or die from shock.", "Потеря руки. Тест T+0, при провале смерть от шока.", stun("1d10"), bleeding),
    row("The target loses the arm and dies.", "Цель теряет руку и погибает."),
    row("The target loses the arm and dies. A firearm held in that hand has a 5% chance to hit a random target within 2d10 m.", "Цель теряет руку и погибает. Если в руке было стрелковое оружие, с вероятностью 5% оно поражает случайную цель в радиусе 2d10 м.")
  ],
  leg: [
    row("", "", fatigue(1)),
    row("A+0 or fall prone and start Bleeding.", "Тест A+0, при провале падение и Кровотечение."),
    row("1d5 A damage.", "1d5 урона в A.", bleeding),
    row("1d5 A damage. Halve SPD, rounding down, until medical aid.", "1d5 урона в A. SPD вдвое меньше с округлением вниз до медпомощи.", prone),
    row("1d10 A damage.", "1d10 урона в A.", fatigue("1d5")),
    row("T+0 or lose the foot. Halve SPD, rounding down, until medical aid.", "Тест T+0, при провале потеря стопы. SPD вдвое меньше с округлением вниз до медпомощи.", bleeding),
    row("The leg is unusable until treated.", "Нога бесполезна до лечения.", prone, stun(1), bleeding),
    row("Lose the leg. T+0 or die from shock.", "Потеря ноги. Тест T+0, при провале смерть от шока.", stun("1d10"), bleeding),
    row("The target loses the leg and dies.", "Цель теряет ногу и погибает."),
    row("The target loses the leg and dies. Difficult Terrain within 1d5 m of the body.", "Цель теряет ногу и погибает. Трудный ландшафт в радиусе 1d5 м от тела.")
  ]
};

const explosive = {
  head: [
    row("Only one Half Action on the target’s next turn.", "Только одно Полудействие в следующий Ход цели."),
    row("", "", blind(1), status("deaf", 1)),
    row("T+0 or 1d10 damage to P and F.", "Тест T+0, при провале 1d10 урона в P и F.", fatigue(2)),
    row("1d10 I damage and a scar.", "1d10 урона в I и Шрам.", prone, stun(1)),
    row("The injury leaves a scar.", "Рана оставляет Шрам.", stun("1d10"), status("deaf")),
    row("The target dies.", "Цель погибает."),
    row("The target dies. Carried ammunition detonates for 1d10+5 Explosive damage with Blast (5). Carried grenades also detonate.", "Цель погибает. Её боеприпасы детонируют и наносят 1d10+5 взрывного урона с Blast (5). Гранаты также детонируют."),
    row("The target dies. Difficult Terrain within 1d5 m of the body.", "Цель погибает. Трудный ландшафт в радиусе 1d5 м от тела."),
    row("The target dies.", "Цель погибает."),
    row("The target dies. Everyone within 2 m tests W+0 or spends their next turn getting as far from the attacker as possible.", "Цель погибает. Все в радиусе 2 м проходят W+0. При провале весь следующий Ход удаляются от атакующего.")
  ],
  torso: [
    row("Knocked back 1d5 m.", "Отбросить на 1d5 м.", prone),
    row("Knocked back 1d5 m. Take 1 Fatigue per metre moved.", "Отбросить на 1d5 м. 1 Усталость за каждый фактически пройденный метр.", prone),
    row("T+0 or Stunned for 1 round and Bleeding.", "Тест T+0, при провале Оглушение на 1 Раунд и Кровотечение."),
    row("Knocked back 1d5 m.", "Отбросить на 1d5 м.", prone, stun(1)),
    row("T+0 or 1d10 T damage and Bleeding.", "Тест T+0, при провале 1d10 урона в T и Кровотечение.", prone, fatigue("1d5")),
    row("Only one Half Action on the target’s next turn.", "Только одно Полудействие в следующий Ход цели.", stun(1), bleeding),
    row("T+0 or fall unconscious.", "Тест T+0, при провале потеря сознания.", prone, stun("1d10"), bleeding),
    row("The target dies.", "Цель погибает."),
    row("The target dies. Carried ammunition detonates for 1d10+5 Explosive damage with Blast (5). Carried grenades also detonate.", "Цель погибает. Её боеприпасы детонируют и наносят 1d10+5 взрывного урона с Blast (5). Гранаты также детонируют."),
    row("The target dies. Carried ammunition detonates for 1d10+5 Explosive damage with Blast (5), and carried grenades detonate. Anyone within 1d10 m tests A+0 or suffers −10 WS and BS for 1 round.", "Цель погибает. Боеприпасы детонируют и наносят 1d10+5 взрывного урона с Blast (5). Гранаты также детонируют. Все в радиусе 1d10 м проходят A+0. При провале −10 к WS и BS на 1 Раунд.")
  ],
  arm: [
    row("", "", fatigue(1)),
    row("Drop everything held in the struck hand. T+0 or Stunned for 1 round.", "Выронить всё из поражённой руки. Тест T+0, при провале Оглушение на 1 Раунд."),
    row("Lose 1d5 fingers and take 1d10 damage to WS and BS. Items held in that hand are destroyed. Explosives detonate.", "Потеря 1d5 пальцев и 1d10 урона в WS и BS. Предметы в руке уничтожены, взрывчатка детонирует."),
    row("The arm is unusable until treated. T+0 or start Bleeding.", "Рука бесполезна до лечения. Тест T+0, при провале Кровотечение.", stun(1)),
    row("T+0 or lose the hand. Take 1d10 damage to WS and BS.", "Тест T+0, при провале потеря кисти. Цель получает 1d10 урона в WS и BS."),
    row("The arm is unusable until treated.", "Рука бесполезна до лечения.", fatigue("1d5"), bleeding),
    row("Lose the arm. T+0 or die from shock.", "Потеря руки. Тест T+0, при провале смерть от шока.", stun("1d10"), fatigue("1d10"), bleeding),
    row("The target loses the arm and dies.", "Цель теряет руку и погибает."),
    row("The target dies. A powered weapon held in that hand detonates for 1d10+5 Energy damage within 2 m.", "Цель погибает. Оружие с источником питания в этой руке взрывается и наносит 1d10+5 энергетического урона в радиусе 2 м."),
    row("The target loses the arm and dies. A powered weapon held in that hand detonates for 1d10+5 Energy damage within 2 m. Carried ammunition detonates for 1d10+5 Explosive damage with Blast (5), and grenades detonate.", "Цель теряет руку и погибает. Оружие с источником питания в этой руке взрывается и наносит 1d10+5 энергетического урона в радиусе 2 м. Боеприпасы детонируют и наносят 1d10+5 взрывного урона с Blast (5). Гранаты также детонируют.")
  ],
  leg: [
    row("Knocked back 1 m. A+0 or fall prone.", "Отбросить на 1 м. Тест A+0, при провале падение."),
    row("Only one Half Action on each of the target’s next 1d5 turns.", "Только одно Полудействие в каждый из следующих 1d5 Ходов цели.", prone),
    row("2d10 A damage.", "2d10 урона в A."),
    row("Knocked 1d5 m away from the blast. Halve SPD for 1d10 rounds, rounding down.", "Отбросить на 1d5 м от эпицентра. SPD вдвое меньше с округлением вниз на 1d10 Раундов.", prone),
    row("1 permanent A damage. T−10 or 1d5 Fatigue.", "1 постоянного урона в A. Тест T−10, при провале 1d5 Усталости."),
    row("The leg is unusable until treated.", "Нога бесполезна до лечения.", fatigue("1d10"), bleeding),
    row("Lose the leg. T+0 or die from shock.", "Потеря ноги. Тест T+0, при провале смерть от шока.", stun("1d10"), fatigue("1d10"), bleeding),
    row("The target dies.", "Цель погибает."),
    row("The target dies. Those within 2 m take 1d10+2 Impact damage.", "Цель погибает. Все в радиусе 2 м получают 1d10+2 ударного урона."),
    row("The target dies. Those within 2 m take 1d10+2 Impact damage. Carried ammunition detonates for 1d10+5 Explosive damage with Blast (5), and grenades detonate.", "Цель погибает. Все в радиусе 2 м получают 1d10+2 ударного урона. Боеприпасы детонируют и наносят 1d10+5 взрывного урона с Blast (5). Гранаты также детонируют.")
  ]
};

const energy = {
  head: [
    row("−10 to all tests except T for 1 round.", "−10 ко всем тестам, кроме T, на 1 Раунд."),
    row("", "", blind(1)),
    row("", "", stun(1), fatigue(1)),
    row("", "", blind("1d5"), fatigue(2)),
    row("", "", blind("1d10"), stun(1)),
    row("Blinded for 1d10 hours. The injury leaves a scar.", "Ослепление на 1d10 часов. Рана оставляет Шрам.", fatigue("1d5")),
    row("The injury leaves a scar.", "Рана оставляет Шрам.", blind(), fatigue("1d10")),
    row("The target dies.", "Цель погибает."),
    row("The target dies.", "Цель погибает."),
    row("The target dies. The burning body moves 2d10 m in a random direction. Combustible material in the path catches fire. Creatures there test A+0 or catch fire too.", "Цель погибает. Горящее тело движется на 2d10 м в случайном направлении. Горючие материалы на пути загораются, существа проходят A+0 или тоже загораются.")
  ],
  torso: [
    row("Only one Half Action on the target’s next turn.", "Только одно Полудействие в следующий Ход цели."),
    row("T+0 or fall prone.", "Тест T+0, при провале падение."),
    row("1d10 T damage.", "1d10 урона в T.", fatigue(2)),
    row("Only one Half Action on the target’s next turn.", "Только одно Полудействие в следующий Ход цели.", fatigue("1d10")),
    row("A+0 or catch fire. T+0 or Stunned for 1 round.", "Тест A+0, при провале Горение. Тест T+0, при провале Оглушение на 1 Раунд.", prone, fatigue("1d5")),
    row("A+0 or catch fire.", "Тест A+0, при провале Горение.", prone, stun("1d10"), fatigue("1d5")),
    row("2d10 T damage.", "2d10 урона в T.", stun("2d10")),
    row("2d10 damage to S, T and A.", "2d10 урона в S, T и A.", stun("2d10")),
    row("The target dies.", "Цель погибает."),
    row("The target dies. Carried ammunition has a 50% chance to detonate for 1d10+5 Explosive damage with Blast (5). Carried grenades and rockets detonate next turn.", "Цель погибает. С вероятностью 50% боеприпасы детонируют и наносят 1d10+5 взрывного урона с Blast (5). Гранаты и ракеты детонируют на следующий Ход.")
  ],
  arm: [
    row("−30 to tests using the struck arm for 1 round.", "−30 к тестам с поражённой рукой на 1 Раунд."),
    row("The arm is unusable for 1d5 rounds.", "Рука бесполезна на 1d5 Раундов.", fatigue(1)),
    row("The arm is unusable until treated.", "Рука бесполезна до лечения.", stun(1), fatigue(2)),
    row("The arm is unusable for 1d10 rounds.", "Рука бесполезна на 1d10 Раундов.", stun(1), fatigue(3)),
    row("Only one Half Action on the target’s next turn.", "Только одно Полудействие в следующий Ход цели.", fatigue("1d5")),
    row("Clothing and light armour on the arm are burned. Take 1d5 damage to WS and BS. T+0 or lose the hand.", "Одежда и лёгкая броня на руке сгорают. Цель получает 1d5 урона в WS и BS. Тест T+0, при провале потеря кисти.", fatigue("1d5")),
    row("The arm is broken and unusable.", "Рука сломана и бесполезна.", stun(1), fatigue("1d5")),
    row("Lose the arm. T+0 or Stunned for 1d5 rounds.", "Потеря руки. Тест T+0, при провале Оглушение на 1d5 Раундов.", fatigue("1d10")),
    row("Lose the arm. T+0 or die from shock. A survivor takes 1d10 Fatigue and is Stunned for 1 round.", "Потеря руки. Тест T+0, при провале смерть от шока. Выжившая цель получает 1d10 Усталости и Оглушение на 1 Раунд."),
    row("The target loses the arm and dies.", "Цель теряет руку и погибает.")
  ],
  leg: [
    row("The target cannot Run or Charge for 2 rounds.", "Цель не может Бежать или совершать Натиск 2 Раунда."),
    row("T+0 or 1 Fatigue.", "Тест T+0, при провале 1 Усталость."),
    row("Halve SPD for 1d5 rounds, rounding down.", "SPD вдвое меньше с округлением вниз на 1d5 Раундов.", stun(1)),
    row("Halve SPD for 1d5 rounds, rounding down.", "SPD вдвое меньше с округлением вниз на 1d5 Раундов.", fatigue(1), prone),
    row("Halve SPD for 2d10 rounds, rounding down.", "SPD вдвое меньше с округлением вниз на 2d10 Раундов.", fatigue(1), prone),
    row("T+0 or lose the foot. Halve SPD, rounding down, until medical aid.", "Тест T+0, при провале потеря стопы. SPD вдвое меньше с округлением вниз до медпомощи.", fatigue(2)),
    row("T+0 or lose the leg.", "Тест T+0, при провале потеря ноги.", stun(1), fatigue("1d5")),
    row("Lose the leg. T+0 or Stunned for 1 round.", "Потеря ноги. Тест T+0, при провале Оглушение на 1 Раунд.", fatigue("1d10"), bleeding),
    row("Lose the leg. T+0 or die from shock.", "Потеря ноги. Тест T+0, при провале смерть от шока."),
    row("The target loses the leg and dies.", "Цель теряет ногу и погибает.")
  ]
};

const chemical = {
  head: [
    row("−5 to all actions for 1 round.", "−5 ко всем действиям на 1 Раунд."),
    row("T+10 or Blinded for one round per Degree of Failure.", "Тест T+10, при провале Ослепление на число Раундов, равное Провалам."),
    row("Cannot speak and takes −20 to BS and P tests for 1 round.", "Цель не может говорить и получает −20 к тестам BS и P на 1 Раунд."),
    row("", "", prone, stun(1)),
    row("2d10 P damage. −10 to WS and BS tests for 1d5 rounds.", "2d10 урона в P. −10 к тестам WS и BS на 1d5 Раундов.", stun(1)),
    row("Roll d5. 1 loses a random eye, 2 loses an ear, 3–4 starts Bleeding, 5 loses some teeth.", "Бросить d5. На 1 потерян случайный глаз, на 2 ухо, на 3–4 Кровотечение, на 5 потеря части зубов."),
    row("While unconscious, take 1 Fatigue per turn from suffocation.", "Пока цель без сознания, она получает 1 Усталость от Удушья каждый Ход.", prone, status("helpless", "1d5")),
    row("", "", stun("1d5"), blind()),
    row("The target enters Frenzy, treating every creature as an enemy. It falls and dies at the end of its turn.", "Цель впадает в Ярость и считает всех существ врагами. В конце своего Хода она падает и погибает."),
    row("The target dies.", "Цель погибает.")
  ],
  torso: [
    row("−20 to P tests for 1 round.", "−20 к тестам P на 1 Раунд."),
    row("−10 to physical actions and −1 SPD for 1 round.", "−10 к Физическим действиям и −1 SPD на 1 Раунд."),
    row("Cannot Aim or Concentrate for 1d5 rounds.", "Цель не может Прицеливаться и Концентрироваться 1d5 Раундов.", fatigue(1)),
    row("At the start of each turn of Suffocation, W+20 or panic for that turn.", "В начале каждого Хода Удушья тест W+20. При провале цель проводит Ход в панике.", status("suffocation", "1d5")),
    row("At the start of each turn while Stunned, T+0 or fall prone.", "В начале каждого Хода Оглушения тест T+0. При провале падение.", stun("1d5")),
    row("1d10 T damage.", "1d10 урона в T.", bleeding, { bloodLoss: 2 }),
    row("2d10 damage to S and A.", "2d10 урона в S и A.", stun(1), prone),
    row("If wearing a closed helmet, the target Suffocates. It can test T+0 on its turn to remove the helmet.", "Если на цели закрытый шлем, цель Задыхается и может снять шлем на своём Ходу при успехе T+0.", stun("1d10")),
    row("T+0 or die from cardiac arrest.", "Тест T+0, при провале смерть от остановки сердца.", prone, status("helpless", "1d5")),
    row("The target dies.", "Цель погибает.")
  ],
  arm: [
    row("Cannot release items from this hand for 1 round. If holding a ranged weapon, the first Half Action must fire it at −30.", "На 1 Раунд цель не может выпускать предметы из этой руки. Если в руке стрелковое оружие, первым Полудействием она обязана выстрелить со штрафом −30."),
    row("Drop everything held in the hand. The arm is unusable for 1 round.", "Выронить всё из поражённой руки. Рука бесполезна на 1 Раунд."),
    row("−20 to tests using the arm for 1d5 rounds.", "−20 к тестам с этой рукой на 1d5 Раундов.", fatigue(2)),
    row("−20 to tests using the arm for 1 hour or until First Aid.", "−20 к тестам с этой рукой на 1 час или до Первой помощи.", fatigue(2)),
    row("For 1d10 rounds, test T+0 each time the arm is used or take 1 Fatigue.", "На 1d10 Раундов при каждом действии этой рукой тест T+0, при провале 1 Усталость."),
    row("The Critical Failure threshold is 61 for tests using the arm for 1d10 rounds.", "Порог критического провала тестов с этой рукой равен 61 на 1d10 Раундов."),
    row("T+0 or the arm becomes unusable.", "Тест T+0, при провале рука становится бесполезной.", fatigue(2)),
    row("The arm is unusable. Tests to treat it take −20.", "Рука бесполезна. Лечение этой конечности получает штраф −20.", stun(2)),
    row("T+0 or die from shock. On survival the arm is unusable and suffers Gangrene.", "Тест T+0, при провале смерть от шока. У выжившей цели рука бесполезна и поражена Гангреной."),
    row("The target dies.", "Цель погибает.")
  ],
  leg: [
    row("A−10 or fall prone.", "Тест A−10, при провале падение."),
    row("T+0 or cannot Run or Charge next turn. With 3+ Degrees of Failure, also take 1 Fatigue.", "Тест T+0, при провале цель не может Бежать или совершать Натиск в следующий Ход. При 3+ Провалах ещё и 1 Усталость."),
    row("For 1d5 rounds, treat ordinary terrain as Difficult and take −20 on tests for actual Difficult Terrain.", "На 1d5 Раундов обычный ландшафт считается Трудным, а тесты настоящего Трудного ландшафта получают −20."),
    row("Halve SPD for 1d5 rounds, rounding down. Take 1 Fatigue each time the target Runs or Charges during that period.", "SPD вдвое меньше с округлением вниз на 1d5 Раундов. В это время каждый Бег или Натиск даёт 1 Усталость.", fatigue(1)),
    row("For 1d10 rounds, each move using the leg requires A−10 or the target falls prone.", "На 1d10 Раундов каждое движение с этой ногой требует A−10. При провале падение."),
    row("T+0 or the foot becomes unusable.", "Тест T+0, при провале стопа становится бесполезной.", fatigue(2)),
    row("T+0 or the leg becomes unusable.", "Тест T+0, при провале нога становится бесполезной.", fatigue(2)),
    row("The leg is unusable. Tests to treat it take −20.", "Нога бесполезна. Лечение этой конечности получает штраф −20.", stun(2)),
    row("T+0 or die from shock. On survival the leg is unusable and suffers Gangrene.", "Тест T+0, при провале смерть от шока. У выжившей цели нога бесполезна и поражена Гангреной."),
    row("The target dies.", "Цель погибает.")
  ]
};

export const criticalTables = Object.freeze({ I: impact, R: rending, X: explosive, E: energy, C: chemical });
