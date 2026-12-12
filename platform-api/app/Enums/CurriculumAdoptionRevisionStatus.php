<?php

namespace App\Enums;

enum CurriculumAdoptionRevisionStatus: string
{
    case Draft = 'draft';
    case Active = 'active';
    case Superseded = 'superseded';
}
