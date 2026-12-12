<?php

namespace App\Enums;

enum GlobalCurriculumStatus: string
{
    case Draft = 'draft';
    case Active = 'active';
    case Archived = 'archived';
}
