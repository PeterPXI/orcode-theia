<?php

namespace App\Enums;

enum InstitutionConfigRevisionStatus: string
{
    case Draft = 'draft';
    case Active = 'active';
    case Superseded = 'superseded';
}
