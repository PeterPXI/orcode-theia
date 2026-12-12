<?php

namespace App\Models;

use Database\Factories\CapabilityFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['code', 'scope', 'name', 'description'])]
class Capability extends Model
{
    /** @use HasFactory<CapabilityFactory> */
    use HasFactory;

    public function institutionAdminGrants(): HasMany
    {
        return $this->hasMany(InstitutionAdminCapabilityGrant::class);
    }
}
