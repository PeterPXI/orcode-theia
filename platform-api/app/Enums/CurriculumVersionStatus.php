<?php

namespace App\Enums;

enum CurriculumVersionStatus: string
{
    case Draft = 'draft';
    case Review = 'review';
    case Published = 'published';
    case Retired = 'retired';
}
