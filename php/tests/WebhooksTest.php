<?php

declare(strict_types=1);

namespace Vertiice\Wflow\Tests;

use PHPUnit\Framework\TestCase;
use Vertiice\Wflow\Webhooks;

/** Vetor oficial de assinatura dos webhooks do wflow. */
final class WebhooksTest extends TestCase
{
    private const SECRET = 'whsec_teste_wflow';
    private const T = 1767225600;
    private const BODY = '{"event":"webhook.test","data":{"message":"olá"}}';
    private const HEADER = 't=1767225600,v1=5f13994481577183c1110367df86f3c0aa65f9ab4a29620be56fd422a1902e28';

    public function testValid(): void
    {
        self::assertTrue(Webhooks::verifySignature(self::SECRET, self::HEADER, self::BODY, 300, self::T));
    }

    public function testBodyChanged(): void
    {
        self::assertFalse(Webhooks::verifySignature(self::SECRET, self::HEADER, self::BODY . ' ', 300, self::T));
    }

    public function testExpired(): void
    {
        self::assertFalse(Webhooks::verifySignature(self::SECRET, self::HEADER, self::BODY, 300, self::T + 301));
    }

    public function testMissingV1(): void
    {
        self::assertFalse(Webhooks::verifySignature(self::SECRET, 't=1767225600', self::BODY, 300, self::T));
    }
}
